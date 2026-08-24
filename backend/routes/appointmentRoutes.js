const express = require("express");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const User = require("../models/User");
const SlotHold = require("../models/SlotHold");
const authMiddleware = require("../middleware/authMiddleware");
const { generatePreVisitSummary } = require("../services/aiService");
const { holdSlot, releaseHold, generateTimeSlots } = require("../services/slotService");
const { sendNotification } = require("../services/emailService");
const { createCalendarEvent, updateCalendarEvent, deleteCalendarEvent } = require("../services/calendarService");

const router = express.Router();

/**
 * POST /api/appointments/hold-slot
 * Temporarily hold a slot for 5 minutes
 */
router.post("/hold-slot", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can hold appointment slots" });
        }

        const { doctorId, date, time } = req.body;
        if (!doctorId || !date || !time) {
            return res.status(400).json({ message: "doctorId, date, and time are required" });
        }

        const hold = await holdSlot({
            doctorId,
            date,
            time,
            patientId: req.user.id
        });

        res.status(200).json({
            message: "Slot held successfully for 5 minutes",
            holdId: hold._id,
            expiresAt: hold.expiresAt,
            date: hold.date,
            time: hold.time
        });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            message: err.message || "Failed to hold slot"
        });
    }
});

/**
 * DELETE /api/appointments/release-hold/:holdId
 * Explicitly release a held slot
 */
router.delete("/release-hold/:holdId", authMiddleware, async (req, res) => {
    try {
        await releaseHold(req.params.holdId, req.user.id);
        res.json({ message: "Slot hold released successfully" });
    } catch (err) {
        res.status(500).json({ message: "Failed to release hold", error: err.message });
    }
});

/**
 * POST /api/appointments
 * Book an appointment with double-booking prevention, AI summary, email, and Google Calendar
 */
router.post("/", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can book appointments" });
        }

        const { doctorId, date, time, symptoms, holdId } = req.body;

        if (!doctorId || !date || !time) {
            return res.status(400).json({ message: "Doctor, date, and time are required" });
        }

        // Validate symptoms input
        let mainSymptoms = "";
        let duration = "";
        let severity = "Moderate";
        let additionalInfo = "";
        let rawSymptoms = "";

        if (typeof symptoms === "object" && symptoms !== null) {
            mainSymptoms = (symptoms.mainSymptoms || "").trim();
            duration = (symptoms.duration || "").trim();
            severity = symptoms.severity || "Moderate";
            additionalInfo = (symptoms.additionalInfo || "").trim();
            rawSymptoms = `${mainSymptoms}. Duration: ${duration || 'N/A'}. Severity: ${severity}. ${additionalInfo}`.trim();
        } else if (typeof symptoms === "string") {
            mainSymptoms = symptoms.trim();
            rawSymptoms = symptoms.trim();
        }

        if (!mainSymptoms) {
            return res.status(400).json({ message: "Please describe your symptoms before confirming the appointment" });
        }

        const doctor = await Doctor.findById(doctorId);
        if (!doctor || !doctor.isActive) {
            return res.status(404).json({ message: "Doctor not found or currently inactive" });
        }

        // Check if doctor is on leave
        if ((doctor.leaveDays || []).includes(date)) {
            return res.status(400).json({ message: "Doctor is on leave on the selected date" });
        }

        // Check working hours and slot validity
        const validSlots = generateTimeSlots(
            doctor.workingHours.start || "09:00",
            doctor.workingHours.end || "17:00",
            doctor.slotDuration || 30
        );
        const slotMatch = validSlots.find(s => s.time === time);
        if (!slotMatch) {
            return res.status(400).json({ message: "Selected time is not a valid slot within doctor's working hours" });
        }

        // CRITICAL DOUBLE-BOOKING CHECK:
        // Ensure no active booked appointment exists for this doctor, date, and time
        const conflict = await Appointment.findOne({
            doctor: doctor._id,
            date: date,
            time: time,
            status: "booked"
        });

        if (conflict) {
            return res.status(409).json({
                message: "This appointment slot is no longer available. It was just booked by another patient. Please select a different time slot."
            });
        }

        // Generate AI Pre-Visit Summary with exact prompt requirement
        let aiResult = {
            urgency: "Medium",
            chiefComplaint: mainSymptoms,
            suggestedQuestions: [
                "When did these symptoms first appear and how rapidly have they developed?",
                "Have you tried any home remedies or over-the-counter medications?",
                "Are you experiencing any associated symptoms like fever or dizziness?"
            ],
            aiStatus: "pending",
            aiError: null
        };

        try {
            aiResult = await generatePreVisitSummary({
                mainSymptoms,
                duration,
                severity,
                additionalInfo
            });
        } catch (aiErr) {
            console.error("AI Pre-Visit generation failed during booking:", aiErr.message);
            aiResult.aiStatus = "failed";
            aiResult.aiError = aiErr.message;
        }

        // Create the appointment record
        const appointment = new Appointment({
            patient: req.user.id,
            doctor: doctor._id,
            date,
            time,
            endTime: slotMatch.endTime,
            duration: doctor.slotDuration || 30,
            symptoms: {
                mainSymptoms,
                duration,
                severity,
                additionalInfo,
                rawText: rawSymptoms
            },
            urgency: aiResult.urgency || "Medium",
            chiefComplaint: aiResult.chiefComplaint || mainSymptoms,
            suggestedQuestions: aiResult.suggestedQuestions || [],
            aiStatus: aiResult.aiStatus || "completed",
            aiError: aiResult.aiError || null,
            status: "booked"
        });

        await appointment.save();

        // Convert / clean up the slot hold
        if (holdId) {
            await SlotHold.findByIdAndUpdate(holdId, { status: "converted" });
        }
        await SlotHold.updateMany(
            { doctor: doctor._id, date, time, status: "active" },
            { status: "converted" }
        );

        // Fetch populated patient and doctor user records for email & calendar
        const patientUser = await User.findById(req.user.id);
        const doctorUser = doctor.user ? await User.findById(doctor.user) : null;

        // 1. Send Confirmation Email to Patient
        sendNotification({
            userId: patientUser._id,
            recipientEmail: patientUser.email,
            subject: `✅ Appointment Confirmed with Dr. ${doctor.name}`,
            message: `Hello ${patientUser.name},\n\nYour appointment has been successfully booked!\n\n• Doctor: Dr. ${doctor.name} (${doctor.specialisation})\n• Date: ${date}\n• Time: ${time} - ${slotMatch.endTime}\n• Symptoms: ${mainSymptoms}\n• Urgency: ${aiResult.urgency}\n\nYou can access your pre-visit summary and appointment details anytime in the Patient Portal.`,
            type: "booking_confirmation",
            appointmentId: appointment._id
        }).catch(e => console.error("Patient email send error:", e.message));

        // 2. Send Notification Email to Doctor
        if (doctor.email || doctorUser?.email) {
            const docEmail = doctorUser?.email || doctor.email;
            const docUserId = doctorUser?._id || patientUser._id;
            sendNotification({
                userId: docUserId,
                recipientEmail: docEmail,
                subject: `🩺 New Appointment Booked: ${patientUser.name} on ${date} at ${time}`,
                message: `Hello Dr. ${doctor.name},\n\nA new patient has scheduled a consultation with you:\n\n• Patient: ${patientUser.name} (${patientUser.email})\n• Date: ${date} at ${time}\n• Chief Complaint: ${aiResult.chiefComplaint}\n• Urgency Level: ${aiResult.urgency}\n• Pre-Visit Summary: View suggested clinical questions in your Doctor Portal.`,
                type: "booking_confirmation",
                appointmentId: appointment._id
            }).catch(e => console.error("Doctor email send error:", e.message));
        }

        // 3. Google Calendar Sync
        try {
            if (patientUser?.googleCalendar?.isConnected) {
                const pCal = await createCalendarEvent(patientUser, {
                    appointment,
                    doctorName: doctor.name,
                    patientName: patientUser.name,
                    specialization: doctor.specialisation
                });
                if (pCal.success && pCal.eventId) {
                    appointment.googleCalendarEventIdPatient = pCal.eventId;
                    appointment.calendarStatus = "synced";
                }
            }

            if (doctorUser?.googleCalendar?.isConnected) {
                const dCal = await createCalendarEvent(doctorUser, {
                    appointment,
                    doctorName: doctor.name,
                    patientName: patientUser.name,
                    specialization: doctor.specialisation
                });
                if (dCal.success && dCal.eventId) {
                    appointment.googleCalendarEventIdDoctor = dCal.eventId;
                    appointment.calendarStatus = "synced";
                }
            }
            await appointment.save();
        } catch (calErr) {
            console.error("Calendar sync error during booking:", calErr.message);
            appointment.calendarStatus = "failed";
            await appointment.save();
        }

        const populatedAppt = await Appointment.findById(appointment._id)
            .populate("doctor", "name specialisation workingHours slotDuration email")
            .populate("patient", "name email phone");

        res.status(201).json({
            message: "Appointment booked successfully",
            appointment: populatedAppt
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({
                message: "This slot is already booked by another patient"
            });
        }
        res.status(500).json({
            message: "Failed to book appointment",
            error: err.message
        });
    }
});

/**
 * GET /api/appointments/my
 * Patient views their appointments
 */
router.get("/my", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can access patient appointments" });
        }

        const appointments = await Appointment.find({ patient: req.user.id })
            .populate("doctor", "name specialisation email workingHours")
            .sort({ date: -1, time: -1 });

        res.json({
            count: appointments.length,
            appointments
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch appointments", error: err.message });
    }
});

/**
 * GET /api/appointments/doctor
 * Doctor views their appointments
 */
router.get("/doctor", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "doctor") {
            return res.status(403).json({ message: "Only doctors can access doctor appointments" });
        }

        const doctor = await Doctor.findOne({
            $or: [{ user: req.user.id }, { email: req.user.email }]
        });

        if (!doctor) {
            return res.status(404).json({ message: "Doctor profile not found for this user account" });
        }

        const { date, status } = req.query;
        const query = { doctor: doctor._id };

        if (date) query.date = date;
        if (status) query.status = status;

        const appointments = await Appointment.find(query)
            .populate("patient", "name email phone")
            .sort({ date: 1, time: 1 });

        res.json({
            count: appointments.length,
            doctor: {
                id: doctor._id,
                name: doctor.name,
                specialisation: doctor.specialisation
            },
            appointments
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch doctor appointments", error: err.message });
    }
});

/**
 * GET /api/appointments/:id
 * Get single appointment details
 */
router.get("/:id", authMiddleware, async (req, res) => {
    try {
        const appointment = await Appointment.findById(req.params.id)
            .populate("doctor", "name specialisation email workingHours")
            .populate("patient", "name email phone");

        if (!appointment) {
            return res.status(404).json({ message: "Appointment not found" });
        }

        // Security check
        if (req.user.role === "patient" && appointment.patient._id.toString() !== req.user.id) {
            return res.status(403).json({ message: "Access denied" });
        }

        res.json({ appointment });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch appointment", error: err.message });
    }
});

/**
 * PUT /api/appointments/:id/reschedule
 * Patient reschedules an appointment
 */
router.put("/:id/reschedule", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "patient") {
            return res.status(403).json({ message: "Only patients can reschedule appointments" });
        }

        const { date, time } = req.body;
        if (!date || !time) {
            return res.status(400).json({ message: "New date and time are required" });
        }

        const appointment = await Appointment.findById(req.params.id);
        if (!appointment) {
            return res.status(404).json({ message: "Appointment not found" });
        }

        if (appointment.patient.toString() !== req.user.id) {
            return res.status(403).json({ message: "You can only reschedule your own appointment" });
        }

        if (!["booked", "affected_by_leave"].includes(appointment.status)) {
            return res.status(400).json({ message: "Only active booked or leave-affected appointments can be rescheduled" });
        }

        const doctor = await Doctor.findById(appointment.doctor);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }

        if ((doctor.leaveDays || []).includes(date)) {
            return res.status(400).json({ message: "Doctor is on leave on this date" });
        }

        const validSlots = generateTimeSlots(
            doctor.workingHours.start || "09:00",
            doctor.workingHours.end || "17:00",
            doctor.slotDuration || 30
        );
        const slotMatch = validSlots.find(s => s.time === time);
        if (!slotMatch) {
            return res.status(400).json({ message: "Selected time is outside doctor's working hours" });
        }

        // Check if target slot is already booked by another appointment
        const conflict = await Appointment.findOne({
            doctor: doctor._id,
            date,
            time,
            status: "booked",
            _id: { $ne: appointment._id }
        });

        if (conflict) {
            return res.status(409).json({ message: "Selected slot is already booked by another patient" });
        }

        const oldDate = appointment.date;
        const oldTime = appointment.time;

        appointment.date = date;
        appointment.time = time;
        appointment.endTime = slotMatch.endTime;
        appointment.status = "booked";
        appointment.cancelReason = "";
        appointment.cancelledBy = null;

        await appointment.save();

        const patientUser = await User.findById(req.user.id);
        const doctorUser = doctor.user ? await User.findById(doctor.user) : null;

        // Update Google Calendar events
        try {
            if (patientUser?.googleCalendar?.isConnected && appointment.googleCalendarEventIdPatient) {
                await updateCalendarEvent(patientUser, appointment.googleCalendarEventIdPatient, {
                    appointment,
                    doctorName: doctor.name,
                    patientName: patientUser.name,
                    specialization: doctor.specialisation
                });
            }

            if (doctorUser?.googleCalendar?.isConnected && appointment.googleCalendarEventIdDoctor) {
                await updateCalendarEvent(doctorUser, appointment.googleCalendarEventIdDoctor, {
                    appointment,
                    doctorName: doctor.name,
                    patientName: patientUser.name,
                    specialization: doctor.specialisation
                });
            }
        } catch (calErr) {
            console.error("Calendar update failed during reschedule:", calErr.message);
        }

        // Send reschedule notifications
        sendNotification({
            userId: patientUser._id,
            recipientEmail: patientUser.email,
            subject: `🔄 Appointment Rescheduled with Dr. ${doctor.name}`,
            message: `Hello ${patientUser.name},\n\nYour appointment with Dr. ${doctor.name} has been rescheduled:\n\n• Previous Time: ${oldDate} at ${oldTime}\n• New Time: ${date} at ${time} - ${slotMatch.endTime}\n\nPlease check your portal for updated details.`,
            type: "appointment",
            appointmentId: appointment._id
        }).catch(e => console.error(e));

        if (doctor.email || doctorUser?.email) {
            sendNotification({
                userId: doctorUser?._id || patientUser._id,
                recipientEmail: doctorUser?.email || doctor.email,
                subject: `🔄 Appointment Rescheduled: ${patientUser.name}`,
                message: `Hello Dr. ${doctor.name},\n\nThe appointment with ${patientUser.name} has been rescheduled to ${date} at ${time}.`,
                type: "appointment",
                appointmentId: appointment._id
            }).catch(e => console.error(e));
        }

        res.json({
            message: "Appointment rescheduled successfully",
            appointment
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to reschedule appointment", error: err.message });
    }
});

/**
 * DELETE /api/appointments/:id/cancel
 * Cancel an appointment
 */
router.delete("/:id", authMiddleware, async (req, res) => {
    try {
        const appointment = await Appointment.findById(req.params.id);
        if (!appointment) {
            return res.status(404).json({ message: "Appointment not found" });
        }

        // Authorization check: patient can cancel their own, doctor can cancel their own, admin can cancel any
        let authorized = false;
        let cancelledBy = "patient";

        if (req.user.role === "patient" && appointment.patient.toString() === req.user.id) {
            authorized = true;
            cancelledBy = "patient";
        } else if (req.user.role === "doctor") {
            const doctor = await Doctor.findOne({
                $or: [{ user: req.user.id }, { email: req.user.email }]
            });
            if (doctor && appointment.doctor.toString() === doctor._id.toString()) {
                authorized = true;
                cancelledBy = "doctor";
            }
        } else if (req.user.role === "admin") {
            authorized = true;
            cancelledBy = "admin";
        }

        if (!authorized) {
            return res.status(403).json({ message: "You do not have permission to cancel this appointment" });
        }

        if (appointment.status === "cancelled") {
            return res.status(400).json({ message: "Appointment is already cancelled" });
        }

        const reason = req.body.reason || `Cancelled by ${cancelledBy}`;
        appointment.status = "cancelled";
        appointment.cancelReason = reason;
        appointment.cancelledBy = cancelledBy;
        await appointment.save();

        // Delete Google Calendar events
        const patientUser = await User.findById(appointment.patient);
        const doctor = await Doctor.findById(appointment.doctor);
        const doctorUser = doctor?.user ? await User.findById(doctor.user) : null;

        try {
            if (patientUser && appointment.googleCalendarEventIdPatient) {
                await deleteCalendarEvent(patientUser, appointment.googleCalendarEventIdPatient);
            }
            if (doctorUser && appointment.googleCalendarEventIdDoctor) {
                await deleteCalendarEvent(doctorUser, appointment.googleCalendarEventIdDoctor);
            }
        } catch (calErr) {
            console.error("Calendar delete failed during cancellation:", calErr.message);
        }

        // Send Cancellation Notifications
        if (patientUser) {
            sendNotification({
                userId: patientUser._id,
                recipientEmail: patientUser.email,
                subject: `❌ Appointment Cancelled: Dr. ${doctor?.name || "Doctor"} on ${appointment.date}`,
                message: `Hello ${patientUser.name},\n\nYour appointment on ${appointment.date} at ${appointment.time} has been cancelled.\nReason: ${reason}`,
                type: "cancellation",
                appointmentId: appointment._id
            }).catch(e => console.error(e));
        }

        if (doctor && (doctor.email || doctorUser?.email)) {
            sendNotification({
                userId: doctorUser?._id || appointment.patient,
                recipientEmail: doctorUser?.email || doctor.email,
                subject: `❌ Appointment Cancelled: ${patientUser?.name || "Patient"} on ${appointment.date}`,
                message: `Hello Dr. ${doctor.name},\n\nThe appointment on ${appointment.date} at ${appointment.time} with ${patientUser?.name} has been cancelled.\nReason: ${reason}`,
                type: "cancellation",
                appointmentId: appointment._id
            }).catch(e => console.error(e));
        }

        res.json({
            message: "Appointment cancelled successfully",
            appointment
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to cancel appointment", error: err.message });
    }
});

module.exports = router;