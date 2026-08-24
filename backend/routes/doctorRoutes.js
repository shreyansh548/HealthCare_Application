const express = require("express");
const bcrypt = require("bcryptjs");
const Doctor = require("../models/Doctor");
const User = require("../models/User");
const Appointment = require("../models/Appointment");
const Notification = require("../models/Notification");
const authMiddleware = require("../middleware/authMiddleware");
const { getDoctorSlots } = require("../services/slotService");
const { sendNotification } = require("../services/emailService");
const { deleteCalendarEvent } = require("../services/calendarService");

const router = express.Router();

/**
 * GET /api/doctors
 * Public search & listing of doctors with optional specialization filter
 */
router.get("/", async (req, res) => {
    try {
        const { search, specialisation } = req.query;
        const query = { isActive: true };

        if (specialisation && specialisation.trim() !== "") {
            query.specialisation = { $regex: specialisation.trim(), $options: "i" };
        }

        if (search && search.trim() !== "") {
            query.$or = [
                { name: { $regex: search.trim(), $options: "i" } },
                { specialisation: { $regex: search.trim(), $options: "i" } },
                { qualification: { $regex: search.trim(), $options: "i" } }
            ];
        }

        const doctors = await Doctor.find(query).sort({ name: 1 });

        // Get distinct specializations list for filter dropdowns
        const specializations = await Doctor.distinct("specialisation", { isActive: true });

        res.json({
            count: doctors.length,
            specializations,
            doctors
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch doctors", error: err.message });
    }
});

/**
 * GET /api/doctors/admin/affected-appointments
 * Admin views all appointments impacted by doctor leave
 */
router.get("/admin/affected-appointments", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can view affected appointments" });
        }

        const affectedAppointments = await Appointment.find({
            $or: [
                { status: "affected_by_leave" },
                { cancelReason: { $regex: /leave/i } }
            ]
        })
        .populate("doctor", "name specialisation email")
        .populate("patient", "name email phone")
        .sort({ date: -1 });

        res.json({
            count: affectedAppointments.length,
            affectedAppointments
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch affected appointments", error: err.message });
    }
});

/**
 * GET /api/doctors/:id
 * Get single doctor profile
 */
router.get("/:id", async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.params.id);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }
        res.json({ doctor });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch doctor profile", error: err.message });
    }
});

/**
 * GET /api/doctors/:id/slots
 * Fetch computed available slots for a doctor on a specific date
 */
router.get("/:id/slots", async (req, res) => {
    try {
        const { date } = req.query;
        if (!date) {
            return res.status(400).json({ message: "Query parameter 'date' (YYYY-MM-DD) is required" });
        }

        // Optional auth token check for patient hold recognition
        let currentPatientId = null;
        if (req.headers.authorization) {
            try {
                const jwt = require("jsonwebtoken");
                const token = req.headers.authorization.split(" ")[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                currentPatientId = decoded.id;
            } catch (e) {
                // Ignore token error for public slots view
            }
        }

        const slotData = await getDoctorSlots(req.params.id, date, currentPatientId);
        res.json(slotData);
    } catch (err) {
        res.status(500).json({ message: err.message || "Failed to generate slots" });
    }
});

/**
 * POST /api/doctors
 * Admin creates a new doctor profile and auto-provisions user account
 */
router.post("/", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can create doctor profiles" });
        }

        const {
            name,
            email,
            password,
            specialisation,
            qualification,
            experience,
            bio,
            workingHours,
            slotDuration,
            leaveDays
        } = req.body;

        if (!name || !email || !specialisation) {
            return res.status(400).json({ message: "Doctor name, email, and specialisation are required" });
        }

        const existingDoc = await Doctor.findOne({ email: email.toLowerCase().trim() });
        if (existingDoc) {
            return res.status(400).json({ message: "A doctor with this email already exists" });
        }

        // Check or create corresponding User account
        let user = await User.findOne({ email: email.toLowerCase().trim() });
        if (!user) {
            const hashedPassword = await bcrypt.hash(password || "Doctor123!", 10);
            user = new User({
                name: name.startsWith("Dr.") ? name : `Dr. ${name}`,
                email: email.toLowerCase().trim(),
                password: hashedPassword,
                role: "doctor"
            });
            await user.save();
        } else if (user.role !== "doctor") {
            user.role = "doctor";
            await user.save();
        }

        const doctor = new Doctor({
            user: user._id,
            name: name.startsWith("Dr.") ? name : `Dr. ${name}`,
            email: email.toLowerCase().trim(),
            specialisation: specialisation.trim(),
            qualification: qualification || "MBBS, MD",
            experience: Number(experience) || 5,
            bio: bio || "Dedicated healthcare professional providing compassionate and comprehensive clinical care.",
            workingHours: {
                start: workingHours?.start || "09:00",
                end: workingHours?.end || "17:00",
                daysOfWeek: workingHours?.daysOfWeek || [1, 2, 3, 4, 5]
            },
            slotDuration: Number(slotDuration) || 30,
            leaveDays: leaveDays || [],
            isActive: true
        });

        await doctor.save();

        res.status(201).json({
            message: "Doctor created successfully",
            doctor,
            userCreated: user.isNew ? { email: user.email, defaultPassword: password || "Doctor123!" } : null
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to create doctor", error: err.message });
    }
});

/**
 * PUT /api/doctors/:id
 * Admin updates doctor profile
 */
router.put("/:id", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can update doctor profiles" });
        }

        const {
            name,
            specialisation,
            qualification,
            experience,
            bio,
            workingHours,
            slotDuration,
            isActive
        } = req.body;

        const doctor = await Doctor.findById(req.params.id);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }

        if (name) doctor.name = name;
        if (specialisation) doctor.specialisation = specialisation;
        if (qualification) doctor.qualification = qualification;
        if (experience !== undefined) doctor.experience = Number(experience);
        if (bio) doctor.bio = bio;
        if (workingHours) {
            if (workingHours.start) doctor.workingHours.start = workingHours.start;
            if (workingHours.end) doctor.workingHours.end = workingHours.end;
            if (workingHours.daysOfWeek) doctor.workingHours.daysOfWeek = workingHours.daysOfWeek;
        }
        if (slotDuration) doctor.slotDuration = Number(slotDuration);
        if (isActive !== undefined) doctor.isActive = Boolean(isActive);

        await doctor.save();

        res.json({
            message: "Doctor profile updated successfully",
            doctor
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to update doctor profile", error: err.message });
    }
});

/**
 * POST /api/doctors/:id/leave
 * Admin marks a doctor on leave for specific date(s)
 * Automatically cancels affected bookings, sends email notifications, and updates Google Calendar
 */
router.post("/:id/leave", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can manage doctor leave" });
        }

        const { date, reason } = req.body;
        if (!date) {
            return res.status(400).json({ message: "Leave date (YYYY-MM-DD) is required" });
        }

        const doctor = await Doctor.findById(req.params.id);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }

        if ((doctor.leaveDays || []).includes(date)) {
            return res.status(400).json({ message: "Doctor is already scheduled on leave for this date" });
        }

        doctor.leaveDays.push(date);
        await doctor.save();

        // 1. Identify all active booked appointments on this leave date
        const affectedAppointments = await Appointment.find({
            doctor: doctor._id,
            date: date,
            status: "booked"
        }).populate("patient", "name email phone");

        let affectedCount = 0;
        const doctorUser = doctor.user ? await User.findById(doctor.user) : null;

        for (const appt of affectedAppointments) {
            appt.status = "affected_by_leave";
            appt.cancelReason = `Doctor placed on leave on ${date}${reason ? `: ${reason}` : ""}`;
            appt.cancelledBy = "admin";
            await appt.save();

            // 2. Remove Google Calendar events
            if (appt.patient) {
                const patientUser = await User.findById(appt.patient._id);
                if (patientUser && appt.googleCalendarEventIdPatient) {
                    await deleteCalendarEvent(patientUser, appt.googleCalendarEventIdPatient).catch(e => {});
                }

                // 3. Enqueue Notification / Email to Affected Patient
                sendNotification({
                    userId: appt.patient._id,
                    recipientEmail: appt.patient.email,
                    subject: `⚠️ Urgent: Appointment Cancelled due to Doctor Leave - Dr. ${doctor.name}`,
                    message: `Dear ${appt.patient.name},\n\nWe regret to inform you that Dr. ${doctor.name} will be on leave on ${date}. Consequently, your appointment at ${appt.time} has been cancelled.\n\nPlease log in to your Patient Portal to reschedule your consultation for an alternative date or choose another specialist. We apologize for any inconvenience caused.`,
                    type: "doctor_leave",
                    appointmentId: appt._id
                }).catch(e => console.error("Error sending leave email to patient:", e.message));
            }

            affectedCount++;
        }

        // 4. Notify the Doctor about the leave confirmation and cancelled appointments
        if (doctor.email || doctorUser?.email) {
            sendNotification({
                userId: doctorUser?._id || req.user.id,
                recipientEmail: doctorUser?.email || doctor.email,
                subject: `🌴 Leave Scheduled for ${date}`,
                message: `Hello Dr. ${doctor.name},\n\nYour leave has been confirmed for ${date}. A total of ${affectedCount} existing appointment(s) have been cancelled and the affected patients have been notified automatically.`,
                type: "doctor_leave"
            }).catch(e => console.error("Error sending leave email to doctor:", e.message));
        }

        res.json({
            message: `Doctor leave added for ${date}`,
            leaveDays: doctor.leaveDays,
            affectedAppointmentsCount: affectedCount
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to record doctor leave", error: err.message });
    }
});

/**
 * DELETE /api/doctors/:id/leave
 * Admin removes a doctor leave date
 */
router.delete("/:id/leave", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can manage doctor leave" });
        }

        const { date } = req.body;
        if (!date) {
            return res.status(400).json({ message: "Leave date to remove is required" });
        }

        const doctor = await Doctor.findById(req.params.id);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }

        doctor.leaveDays = (doctor.leaveDays || []).filter(d => d !== date);
        await doctor.save();

        res.json({
            message: `Doctor leave removed for ${date}`,
            leaveDays: doctor.leaveDays
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to remove doctor leave", error: err.message });
    }
});

module.exports = router;