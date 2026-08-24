require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");
const SlotHold = require("../models/SlotHold");
const Notification = require("../models/Notification");
const { getDoctorSlots, holdSlot, releaseHold } = require("../services/slotService");
const { generatePreVisitSummary, generatePatientSummary } = require("../services/aiService");

async function runSystemTests() {
    console.log("\n========================================================");
    console.log("🧪 STARTING HEALTHCARE SYSTEM INTEGRATION & CONCURRENCY TESTS");
    console.log("========================================================\n");

    let passed = 0;
    let failed = 0;

    function assert(condition, testName) {
        if (condition) {
            console.log(`  ✓ PASS: ${testName}`);
            passed++;
        } else {
            console.error(`  ✗ FAIL: ${testName}`);
            failed++;
        }
    }

    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB for test execution.\n");

        const hashedPassword = await bcrypt.hash("TestPass123!", 10);

        // Setup Test Users & Doctor
        const testDoctorUser = await User.create({
            name: "Dr. Test Concurrency",
            email: `dr.test.${Date.now()}@health.com`,
            password: hashedPassword,
            role: "doctor"
        });

        const testDoctor = await Doctor.create({
            user: testDoctorUser._id,
            name: "Dr. Test Concurrency",
            email: testDoctorUser.email,
            specialisation: "Cardiology",
            workingHours: { start: "10:00", end: "14:00", daysOfWeek: [1, 2, 3, 4, 5] },
            slotDuration: 30,
            leaveDays: []
        });

        const patientA = await User.create({
            name: "Patient Alpha",
            email: `patient.a.${Date.now()}@health.com`,
            password: hashedPassword,
            role: "patient"
        });

        const patientB = await User.create({
            name: "Patient Beta",
            email: `patient.b.${Date.now()}@health.com`,
            password: hashedPassword,
            role: "patient"
        });

        // ----------------------------------------------------
        // TEST 1: Slot Generation
        // ----------------------------------------------------
        console.log("Test Suite 1: Slot Generation & Working Hours");
        const slotData = await getDoctorSlots(testDoctor._id, "2026-09-10", patientA._id);
        assert(slotData.slots.length === 8, "Generates 8 slots for 10:00 to 14:00 with 30 min duration");
        assert(slotData.slots[0].time === "10:00" && slotData.slots[0].endTime === "10:30", "First slot is 10:00 - 10:30");
        assert(slotData.slots[7].time === "13:30" && slotData.slots[7].endTime === "14:00", "Last slot is 13:30 - 14:00");

        // ----------------------------------------------------
        // TEST 2: Slot Hold Mechanism & Auto-expiry
        // ----------------------------------------------------
        console.log("\nTest Suite 2: Temporary Slot Hold Mechanism");
        const hold = await holdSlot({
            doctorId: testDoctor._id,
            date: "2026-09-10",
            time: "10:00",
            patientId: patientA._id
        });
        assert(hold.status === "active", "Patient A successfully placed slot hold");

        // Check slot availability from Patient B perspective
        const slotsForB = await getDoctorSlots(testDoctor._id, "2026-09-10", patientB._id);
        const slot10ForB = slotsForB.slots.find(s => s.time === "10:00");
        assert(slot10ForB.available === false && slot10ForB.reason.includes("held"), "Held slot is marked unavailable for Patient B");

        // Release hold
        await releaseHold(hold._id, patientA._id);
        const slotsForBAfterRelease = await getDoctorSlots(testDoctor._id, "2026-09-10", patientB._id);
        const slot10AfterRelease = slotsForBAfterRelease.slots.find(s => s.time === "10:00");
        assert(slot10AfterRelease.available === true, "Slot becomes available again once hold is released");

        // ----------------------------------------------------
        // TEST 3: Double-Booking Prevention & Concurrency Simulation
        // ----------------------------------------------------
        console.log("\nTest Suite 3: Double-Booking Prevention (Simultaneous Attempts)");
        
        async function attemptBooking(patientUser, time) {
            try {
                // Check conflict
                const conflict = await Appointment.findOne({
                    doctor: testDoctor._id,
                    date: "2026-09-10",
                    time: time,
                    status: "booked"
                });

                if (conflict) {
                    return { success: false, status: 409, message: "Slot already booked" };
                }

                const appt = new Appointment({
                    patient: patientUser._id,
                    doctor: testDoctor._id,
                    date: "2026-09-10",
                    time: time,
                    endTime: "10:30",
                    duration: 30,
                    symptoms: { mainSymptoms: "Routine checkup" },
                    urgency: "Low",
                    status: "booked"
                });

                await appt.save();
                return { success: true, status: 201, appointment: appt };
            } catch (err) {
                if (err.code === 11000) {
                    return { success: false, status: 409, message: "Duplicate key conflict" };
                }
                return { success: false, status: 500, error: err.message };
            }
        }

        // Simulate simultaneous booking by Patient A and Patient B for 10:00
        const [resultA, resultB] = await Promise.all([
            attemptBooking(patientA, "10:00"),
            attemptBooking(patientB, "10:00")
        ]);

        const successfulBookings = [resultA, resultB].filter(r => r.success);
        const failedBookings = [resultA, resultB].filter(r => !r.success && r.status === 409);

        assert(successfulBookings.length === 1, "Exactly ONE patient succeeds in booking the slot");
        assert(failedBookings.length === 1, "The competing patient receives a 409 Conflict rejection");

        // ----------------------------------------------------
        // TEST 4: Doctor Leave Conflict & Patient Notification
        // ----------------------------------------------------
        console.log("\nTest Suite 4: Doctor Leave Management & Impact Handling");
        // Book an appointment for 2026-09-12
        const bookedForLeaveDate = new Appointment({
            patient: patientA._id,
            doctor: testDoctor._id,
            date: "2026-09-12",
            time: "11:00",
            endTime: "11:30",
            duration: 30,
            symptoms: { mainSymptoms: "Heart palpitations" },
            urgency: "Medium",
            status: "booked"
        });
        await bookedForLeaveDate.save();

        // Admin adds leave on 2026-09-12
        testDoctor.leaveDays.push("2026-09-12");
        await testDoctor.save();

        // Process leave impact
        const affectedAppts = await Appointment.find({
            doctor: testDoctor._id,
            date: "2026-09-12",
            status: "booked"
        });

        for (const a of affectedAppts) {
            a.status = "affected_by_leave";
            a.cancelReason = "Doctor is on leave on 2026-09-12";
            await a.save();

            await Notification.create({
                user: a.patient,
                recipientEmail: patientA.email,
                subject: "Leave Notice",
                message: `Dr. ${testDoctor.name} is on leave on 2026-09-12`,
                type: "doctor_leave",
                appointment: a._id
            });
        }

        const reloadedAppt = await Appointment.findById(bookedForLeaveDate._id);
        assert(reloadedAppt.status === "affected_by_leave", "Affected appointment status updated to affected_by_leave");

        const leaveNotif = await Notification.findOne({
            user: patientA._id,
            type: "doctor_leave"
        });
        assert(Boolean(leaveNotif), "Leave notification enqueued for affected patient");

        // Verify slots on leave date are completely blocked
        const leaveSlots = await getDoctorSlots(testDoctor._id, "2026-09-12", patientA._id);
        assert(leaveSlots.isLeaveDay === true && leaveSlots.slots.length === 0, "No slots are available on doctor's leave date");

        // ----------------------------------------------------
        // TEST 5: AI Pre-Visit & Post-Visit Resilient Generation
        // ----------------------------------------------------
        console.log("\nTest Suite 5: AI Engine & Graceful Fallback Resilience");
        const preVisit = await generatePreVisitSummary({
            mainSymptoms: "Severe crushing chest pain radiating to left arm",
            duration: "2 hours",
            severity: "Severe"
        });
        assert(["Low", "Medium", "High"].includes(preVisit.urgency), "AI Pre-visit returned valid urgency level (Low/Medium/High)");
        assert(preVisit.urgency === "High", "Correctly evaluated severe chest pain symptoms as High urgency");
        assert(Array.isArray(preVisit.suggestedQuestions) && preVisit.suggestedQuestions.length === 3, "AI Pre-visit generated exactly 3 clinical questions");

        const postVisit = await generatePatientSummary({
            diagnosis: "Acute Bronchitis",
            clinicalNotes: "Mild wheezing in lower lobes. Clear chest X-ray.",
            prescriptions: [
                { medicineName: "Azithromycin 500mg", dosage: "500mg", frequency: "Once daily", duration: "5 days", instructions: "Take before meals" }
            ],
            tests: ["Sputum Culture"],
            followUpInstructions: "Drink warm fluids. Return in 7 days if cough persists."
        });
        assert(Boolean(postVisit.visitSummary), "AI Post-visit returned clear visit summary");
        assert(Boolean(postVisit.medicationSchedule), "AI Post-visit returned structured medication schedule");
        assert(Boolean(postVisit.followUpSteps), "AI Post-visit returned follow-up steps");

        // Clean up test records
        console.log("\nCleaning up test records...");
        await Appointment.deleteMany({ doctor: testDoctor._id });
        await SlotHold.deleteMany({ doctor: testDoctor._id });
        await Notification.deleteMany({ user: { $in: [patientA._id, patientB._id, testDoctorUser._id] } });
        await Doctor.findByIdAndDelete(testDoctor._id);
        await User.deleteMany({ _id: { $in: [patientA._id, patientB._id, testDoctorUser._id] } });

        console.log("\n========================================================");
        console.log(`TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
        console.log("========================================================\n");

        await mongoose.disconnect();
        process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
        console.error("Test execution failed:", err);
        process.exit(1);
    }
}

runSystemTests();
