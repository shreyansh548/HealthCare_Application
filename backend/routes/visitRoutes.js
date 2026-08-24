const express = require("express");
const Visit = require("../models/Visit");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const User = require("../models/User");
const MedicationReminder = require("../models/MedicationReminder");
const authMiddleware = require("../middleware/authMiddleware");
const { generatePatientSummary } = require("../services/aiService");
const { sendNotification } = require("../services/emailService");

const router = express.Router();

/**
 * Helper to calculate medication scheduled times based on frequency string
 */
function getTimesForFrequency(freqStr) {
    const f = (freqStr || "").toLowerCase();
    if (f.includes("three") || f.includes("3") || f.includes("tds") || f.includes("tid")) {
        return ["08:00", "14:00", "20:00"];
    } else if (f.includes("twice") || f.includes("2") || f.includes("bd") || f.includes("bid")) {
        return ["09:00", "21:00"];
    } else if (f.includes("four") || f.includes("4") || f.includes("qid")) {
        return ["08:00", "12:00", "16:00", "20:00"];
    } else if (f.includes("night") || f.includes("bedtime") || f.includes("hs")) {
        return ["21:30"];
    } else if (f.includes("morning") || f.includes("once") || f.includes("1") || f.includes("od")) {
        return ["08:30"];
    }
    return ["09:00", "21:00"];
}

/**
 * Helper to calculate end date from duration string
 */
function calculateEndDate(startDateStr, durationStr) {
    const d = new Date(startDateStr);
    let daysToAdd = 5; // default 5 days

    const numMatch = (durationStr || "").match(/\d+/);
    const count = numMatch ? parseInt(numMatch[0]) : 5;

    const lower = (durationStr || "").toLowerCase();
    if (lower.includes("week")) {
        daysToAdd = count * 7;
    } else if (lower.includes("month")) {
        daysToAdd = count * 30;
    } else {
        daysToAdd = count;
    }

    d.setDate(d.getDate() + daysToAdd);
    return d.toISOString().split("T")[0];
}

/**
 * POST /api/visits
 * Doctor records clinical notes, structured prescription, generates AI post-visit summary & schedules reminders
 */
router.post("/", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "doctor") {
            return res.status(403).json({ message: "Only doctors can record visit notes" });
        }

        const {
            appointmentId,
            diagnosis,
            clinicalNotes,
            prescriptions, // Array of { medicineName, dosage, frequency, duration, instructions }
            medicines,     // Fallback string array
            tests,         // Array of strings
            followUpInstructions
        } = req.body;

        if (!appointmentId || !diagnosis) {
            return res.status(400).json({ message: "Appointment ID and diagnosis are required" });
        }

        const doctor = await Doctor.findOne({
            $or: [{ user: req.user.id }, { email: req.user.email }]
        });

        if (!doctor) {
            return res.status(404).json({ message: "Doctor profile not found" });
        }

        const appointment = await Appointment.findById(appointmentId);
        if (!appointment) {
            return res.status(404).json({ message: "Appointment not found" });
        }

        if (appointment.doctor.toString() !== doctor._id.toString()) {
            return res.status(403).json({ message: "You can only record clinical notes for your own appointments" });
        }

        if (appointment.status !== "booked") {
            return res.status(400).json({ message: "Visit notes can only be recorded for active booked appointments" });
        }

        const existingVisit = await Visit.findOne({ appointment: appointmentId });
        if (existingVisit) {
            return res.status(400).json({ message: "Visit notes already exist for this appointment" });
        }

        // Format prescriptions list
        let formattedPrescriptions = [];
        if (Array.isArray(prescriptions) && prescriptions.length > 0) {
            formattedPrescriptions = prescriptions.filter(p => p.medicineName && p.medicineName.trim() !== "");
        } else if (Array.isArray(medicines) && medicines.length > 0) {
            formattedPrescriptions = medicines.map(m => ({
                medicineName: m,
                dosage: "1 dose",
                frequency: "Twice a day",
                duration: "5 days",
                instructions: "Take after meals"
            }));
        }

        // Generate AI Post-Visit Summary with exact required prompt
        let aiResult = {
            visitSummary: `Doctor's diagnosis: ${diagnosis}. ${clinicalNotes || ""}`,
            medicationSchedule: formattedPrescriptions.map(p => `• ${p.medicineName} (${p.dosage}): Take ${p.frequency} for ${p.duration}`).join("\n"),
            followUpSteps: followUpInstructions || "Rest and monitor your symptoms. Follow up if needed.",
            rawResponse: "",
            aiStatus: "pending"
        };

        try {
            aiResult = await generatePatientSummary({
                diagnosis,
                clinicalNotes,
                prescriptions: formattedPrescriptions,
                tests: Array.isArray(tests) ? tests : [],
                followUpInstructions
            });
        } catch (aiErr) {
            console.error("AI Post-visit summary generation failed:", aiErr.message);
            aiResult.aiStatus = "failed";
        }

        const visit = new Visit({
            appointment: appointmentId,
            doctor: doctor._id,
            patient: appointment.patient,
            diagnosis,
            clinicalNotes: clinicalNotes || "",
            prescriptions: formattedPrescriptions,
            medicines: formattedPrescriptions.map(p => p.medicineName),
            tests: Array.isArray(tests) ? tests.filter(Boolean) : [],
            followUpInstructions: followUpInstructions || "",
            patientSummary: aiResult.visitSummary,
            aiSummary: {
                visitSummary: aiResult.visitSummary || "",
                medicationSchedule: aiResult.medicationSchedule || "",
                followUpSteps: aiResult.followUpSteps || "",
                rawResponse: aiResult.rawResponse || ""
            },
            aiStatus: aiResult.aiStatus || "completed"
        });

        await visit.save();

        // Update appointment status to completed
        appointment.status = "completed";
        await appointment.save();

        // Schedule Medication Reminders for patient
        const todayStr = new Date().toISOString().split("T")[0];
        for (const rx of formattedPrescriptions) {
            const endDate = calculateEndDate(todayStr, rx.duration);
            const scheduledTimes = getTimesForFrequency(rx.frequency);

            const reminder = new MedicationReminder({
                patient: appointment.patient,
                doctor: doctor._id,
                appointment: appointment._id,
                visit: visit._id,
                medicineName: rx.medicineName,
                dosage: rx.dosage,
                frequency: rx.frequency,
                duration: rx.duration,
                instructions: rx.instructions,
                scheduledTimes,
                startDate: todayStr,
                endDate,
                status: "active"
            });

            await reminder.save();
        }

        // Send Post-Visit Summary notification & email to Patient
        const patientUser = await User.findById(appointment.patient);
        if (patientUser) {
            sendNotification({
                userId: patientUser._id,
                recipientEmail: patientUser.email,
                subject: `📋 Post-Visit Summary & Prescription from Dr. ${doctor.name}`,
                message: `Hello ${patientUser.name},\n\nYour consultation summary is now ready.\n\n• Diagnosis: ${diagnosis}\n• Visit Summary: ${aiResult.visitSummary}\n• Medication Schedule:\n${aiResult.medicationSchedule}\n• Follow-Up Steps: ${aiResult.followUpSteps}\n\nYou can review your complete clinical notes, prescriptions, and active medication reminders in the Patient Portal.`,
                type: "general",
                appointmentId: appointment._id
            }).catch(e => console.error("Error sending post-visit email:", e.message));
        }

        res.status(201).json({
            message: "Visit notes and prescription recorded successfully",
            visit
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to save visit notes", error: err.message });
    }
});

/**
 * GET /api/visits/my
 * Patient views their visit records and post-visit summaries
 */
router.get("/my", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can access patient visit records" });
        }

        const visits = await Visit.find({ patient: req.user.id })
            .populate("doctor", "name specialisation email")
            .populate("appointment", "date time symptoms urgency chiefComplaint")
            .sort({ createdAt: -1 });

        res.json({
            count: visits.length,
            visits
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch visit records", error: err.message });
    }
});

/**
 * GET /api/visits/reminders/my
 * Patient views their active medication reminders
 */
router.get("/reminders/my", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can access medication reminders" });
        }

        const reminders = await MedicationReminder.find({ patient: req.user.id })
            .populate("doctor", "name specialisation")
            .sort({ status: 1, createdAt: -1 });

        res.json({
            count: reminders.length,
            reminders
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch medication reminders", error: err.message });
    }
});

/**
 * GET /api/visits/doctor
 * Doctor views past visits recorded
 */
router.get("/doctor", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "doctor") {
            return res.status(403).json({ message: "Only doctors can access doctor visit records" });
        }

        const doctor = await Doctor.findOne({
            $or: [{ user: req.user.id }, { email: req.user.email }]
        });

        if (!doctor) {
            return res.status(404).json({ message: "Doctor profile not found" });
        }

        const visits = await Visit.find({ doctor: doctor._id })
            .populate("patient", "name email phone")
            .populate("appointment", "date time symptoms urgency")
            .sort({ createdAt: -1 });

        res.json({
            count: visits.length,
            visits
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch doctor visit records", error: err.message });
    }
});

/**
 * GET /api/visits/:appointmentId
 * Get single visit by appointment ID
 */
router.get("/:appointmentId", authMiddleware, async (req, res) => {
    try {
        const visit = await Visit.findOne({ appointment: req.params.appointmentId })
            .populate("doctor", "name specialisation email")
            .populate("patient", "name email phone");

        if (!visit) {
            return res.status(404).json({ message: "Visit records not found for this appointment" });
        }

        res.json({ visit });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch visit", error: err.message });
    }
});

module.exports = router;