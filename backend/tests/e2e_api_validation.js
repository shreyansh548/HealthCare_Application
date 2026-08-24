require("dotenv").config();

const BASE_URL = "http://localhost:5000/api";

async function runE2EValidation() {
    console.log("\n========================================================");
    console.log("🚀 EXECUTING COMPLETE END-TO-END HTTP API VALIDATION");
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
        // 1. Health check
        console.log("Phase 1: Server & Database Health");
        const healthRes = await fetch(`${BASE_URL}/health`).then(r => r.json());
        assert(healthRes.status === "ok" && healthRes.database === "connected", "Health endpoint responds with database: connected");

        // 2. Patient Login
        console.log("\nPhase 2: Patient Portal Authentication & Search");
        const patientLogin = await fetch(`${BASE_URL}/users/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "patient.sarah@health.com", password: "Password123!", role: "patient" })
        }).then(r => r.json());
        assert(Boolean(patientLogin.token) && patientLogin.user?.role === "patient", "Patient Sarah authenticated successfully");
        const patientToken = patientLogin.token;

        // 3. Doctor Search with Specialization
        const docRes = await fetch(`${BASE_URL}/doctors?specialisation=Dermatology`).then(r => r.json());
        assert(docRes.doctors.length > 0 && docRes.doctors[0].specialisation === "Dermatology", "Searched doctors by specialization (Dermatology)");
        const drChen = docRes.doctors[0];

        // 4. Slot Generation on a weekday (Tuesday 2026-08-25)
        console.log("\nPhase 3: Slot Generation & Temporary Slot Hold");
        const dateStr = "2026-08-25";

        const slotsRes = await fetch(`${BASE_URL}/doctors/${drChen._id}/slots?date=${dateStr}`, {
            headers: { Authorization: `Bearer ${patientToken}` }
        }).then(r => r.json());
        assert(Array.isArray(slotsRes.slots) && slotsRes.slots.length > 0, `Computed ${slotsRes.slots.length} available slots for Dr. Chen on ${dateStr}`);
        const chosenSlot = slotsRes.slots.find(s => s.available);
        assert(Boolean(chosenSlot), `Found open slot at ${chosenSlot.time}`);

        // 5. Temporary Slot Hold (5-minute countdown)
        const holdRes = await fetch(`${BASE_URL}/appointments/hold-slot`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${patientToken}`
            },
            body: JSON.stringify({
                doctorId: drChen._id,
                date: dateStr,
                time: chosenSlot.time
            })
        }).then(r => r.json());
        assert(Boolean(holdRes.holdId) && Boolean(holdRes.expiresAt), `Successfully placed 5-minute temporary slot hold (HoldId: ${holdRes.holdId})`);

        // 6. Appointment Booking with Symptoms and AI Triage
        console.log("\nPhase 4: Symptom Intake, AI Pre-Visit Triage & Booking");
        const bookRes = await fetch(`${BASE_URL}/appointments`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${patientToken}`
            },
            body: JSON.stringify({
                doctorId: drChen._id,
                date: dateStr,
                time: chosenSlot.time,
                symptoms: {
                    mainSymptoms: "Persistent itchy red rash on forearm and neck",
                    duration: "4 days",
                    severity: "Moderate",
                    additionalInfo: "Started after using new detergent."
                },
                holdId: holdRes.holdId
            })
        }).then(r => r.json());

        assert(Boolean(bookRes.appointment?._id), "Appointment successfully booked and saved to database");
        assert(["Low", "Medium", "High"].includes(bookRes.appointment?.urgency), `AI Pre-Visit Urgency triage generated: ${bookRes.appointment?.urgency}`);
        assert(Array.isArray(bookRes.appointment?.suggestedQuestions) && bookRes.appointment.suggestedQuestions.length === 3, "AI Pre-Visit produced exactly 3 suggested clinical questions");
        const newAppointmentId = bookRes.appointment._id;

        // 7. Double-Booking Prevention Check on the same slot
        console.log("\nPhase 5: Double-Booking Prevention Verification");
        const secondPatientLogin = await fetch(`${BASE_URL}/users/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "patient.michael@health.com", password: "Password123!", role: "patient" })
        }).then(r => r.json());
        const patientBToken = secondPatientLogin.token;

        const doubleBookAttempt = await fetch(`${BASE_URL}/appointments`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${patientBToken}`
            },
            body: JSON.stringify({
                doctorId: drChen._id,
                date: dateStr,
                time: chosenSlot.time,
                symptoms: { mainSymptoms: "Compromised slot collision test" }
            })
        });
        assert(doubleBookAttempt.status === 409, "Double booking attempt safely rejected with HTTP 409 Conflict");

        // 8. Doctor Portal Login & Clinical Consultation
        console.log("\nPhase 6: Doctor Consultation, Prescriptions & AI Post-Visit Summary");
        const doctorLogin = await fetch(`${BASE_URL}/users/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "dr.chen@health.com", password: "Password123!", role: "doctor" })
        }).then(r => r.json());
        assert(Boolean(doctorLogin.token) && doctorLogin.user?.role === "doctor", "Doctor Dr. Emily Chen authenticated successfully");
        const doctorToken = doctorLogin.token;

        const docAppts = await fetch(`${BASE_URL}/appointments/doctor`, {
            headers: { Authorization: `Bearer ${doctorToken}` }
        }).then(r => r.json());
        const apptForDoc = docAppts.appointments.find(a => a._id === newAppointmentId);
        assert(Boolean(apptForDoc), "Doctor retrieved the booked appointment in schedule");

        // Doctor submits clinical visit notes & structured prescription
        const visitSaveRes = await fetch(`${BASE_URL}/visits`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${doctorToken}`
            },
            body: JSON.stringify({
                appointmentId: newAppointmentId,
                diagnosis: "Contact Dermatitis (Irritant Induced)",
                clinicalNotes: "Erythematous papules on bilateral forearms. No systemic signs.",
                prescriptions: [
                    {
                        medicineName: "Hydrocortisone Cream 1%",
                        dosage: "Apply thin layer",
                        frequency: "Twice a day",
                        duration: "7 days",
                        instructions: "Apply locally morning and evening on affected areas"
                    },
                    {
                        medicineName: "Cetirizine 10mg",
                        dosage: "10 mg",
                        frequency: "Once daily at night",
                        duration: "7 days",
                        instructions: "Take 1 tablet after dinner before bedtime"
                    }
                ],
                tests: ["Skin Patch Allergy Test"],
                followUpInstructions: "Avoid suspected detergent. Keep skin moisturized. Review in 7 days."
            })
        }).then(r => r.json());

        assert(Boolean(visitSaveRes.visit?._id), "Clinical visit notes & multi-medicine prescriptions saved");
        assert(Boolean(visitSaveRes.visit?.aiSummary?.visitSummary), "AI Post-Visit Summary generated with clear visit summary");
        assert(Boolean(visitSaveRes.visit?.aiSummary?.medicationSchedule), "AI Post-Visit Summary generated structured medication schedule");

        // 9. Patient views Medication Reminders
        console.log("\nPhase 7: Medication Reminders & Patient Records Verification");
        const remindersRes = await fetch(`${BASE_URL}/visits/reminders/my`, {
            headers: { Authorization: `Bearer ${patientToken}` }
        }).then(r => r.json());
        assert(remindersRes.reminders.length >= 2, `Patient retrieved active scheduled medication reminders (${remindersRes.reminders.length} active)`);

        // 10. Admin Portal & Doctor Leave Management
        console.log("\nPhase 8: Admin Portal, Leave Conflict Resolution & Notification Queue");
        const adminLogin = await fetch(`${BASE_URL}/users/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "admin@health.com", password: "Password123!", role: "admin" })
        }).then(r => r.json());
        assert(Boolean(adminLogin.token) && adminLogin.user?.role === "admin", "Admin authenticated successfully");
        const adminToken = adminLogin.token;

        const adminStats = await fetch(`${BASE_URL}/users/admin/stats`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        }).then(r => r.json());
        assert(adminStats.stats?.totalDoctors >= 5, `Admin retrieved system statistics (${adminStats.stats.totalDoctors} doctors, ${adminStats.stats.totalAppointments} appointments)`);

        // Admin schedules leave
        const leaveDateTarget = "2026-09-20";
        const addLeaveRes = await fetch(`${BASE_URL}/doctors/${drChen._id}/leave`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${adminToken}`
            },
            body: JSON.stringify({
                date: leaveDateTarget,
                reason: "Dermatology World Congress"
            })
        }).then(r => r.json());
        assert(addLeaveRes.leaveDays?.includes(leaveDateTarget), `Admin scheduled leave for Dr. Chen on ${leaveDateTarget}`);

        // Admin checks notification queue
        const notifQueue = await fetch(`${BASE_URL}/notifications/all`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        }).then(r => r.json());
        assert(notifQueue.notifications.length > 0 && typeof notifQueue.stats?.sent === "number", `Admin retrieved notification queue (${notifQueue.stats.sent} delivered, ${notifQueue.stats.pending} pending)`);

        console.log("\n========================================================");
        console.log(`✓ COMPLETE E2E VALIDATION: ${passed} PASSED | ${failed} FAILED`);
        console.log("========================================================\n");

        process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
        console.error("E2E Validation Failed:", err);
        process.exit(1);
    }
}

runE2EValidation();
