const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

/**
 * POST /api/users/register
 * Patient registration
 */
router.post("/register", async (req, res) => {
    try {
        const { name, email, password, phone } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email, and password are required" });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long" });
        }

        const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
        if (existingUser) {
            return res.status(400).json({ message: "An account with this email already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = new User({
            name: name.trim(),
            email: email.toLowerCase().trim(),
            password: hashedPassword,
            role: "patient",
            phone: phone || ""
        });

        await user.save();

        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET || "healthcare_jwt_secret_2026",
            { expiresIn: "7d" }
        );

        res.status(201).json({
            message: "User registered successfully",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone
            }
        });
    } catch (err) {
        res.status(500).json({ message: "Registration failed", error: err.message });
    }
});

/**
 * POST /api/users/login
 * Role-based login for Patient, Doctor, and Admin
 */
router.post("/login", async (req, res) => {
    try {
        const { email, password, role } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        const user = await User.findOne({ email: email.toLowerCase().trim() });
        if (!user) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        // If specific role requested during login, verify match
        if (role && role !== user.role) {
            return res.status(403).json({
                message: `This account is registered as a ${user.role}. Please log in through the ${user.role} portal.`
            });
        }

        // If user is doctor, link doctor profile details
        let doctorProfile = null;
        if (user.role === "doctor") {
            doctorProfile = await Doctor.findOne({
                $or: [{ user: user._id }, { email: user.email }]
            });
            if (doctorProfile && !doctorProfile.user) {
                doctorProfile.user = user._id;
                await doctorProfile.save();
            }
        }

        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET || "healthcare_jwt_secret_2026",
            { expiresIn: "7d" }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone,
                doctorId: doctorProfile?._id || null,
                googleCalendarConnected: Boolean(user.googleCalendar?.isConnected)
            }
        });
    } catch (err) {
        res.status(500).json({ message: "Login failed", error: err.message });
    }
});

/**
 * GET /api/users/profile
 * Get profile of logged-in user
 */
router.get("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("-password");
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        let doctor = null;
        if (user.role === "doctor") {
            doctor = await Doctor.findOne({
                $or: [{ user: user._id }, { email: user.email }]
            });
        }

        res.json({
            user,
            doctor
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch profile", error: err.message });
    }
});

/**
 * PUT /api/users/profile
 * Update profile of logged-in user
 */
router.put("/profile", authMiddleware, async (req, res) => {
    try {
        const { name, phone } = req.body;
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        if (name) user.name = name.trim();
        if (phone !== undefined) user.phone = phone.trim();

        await user.save();

        res.json({
            message: "Profile updated successfully",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone
            }
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to update profile", error: err.message });
    }
});

/**
 * GET /api/users/admin/stats
 * Admin dashboard overview analytics
 */
router.get("/admin/stats", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can view system stats" });
        }

        const totalDoctors = await Doctor.countDocuments({ isActive: true });
        const totalPatients = await User.countDocuments({ role: "patient" });
        const totalAppointments = await Appointment.countDocuments();
        const upcomingAppointments = await Appointment.countDocuments({ status: "booked" });
        const completedAppointments = await Appointment.countDocuments({ status: "completed" });
        const cancelledAppointments = await Appointment.countDocuments({
            status: { $in: ["cancelled", "affected_by_leave"] }
        });

        // Today's date string YYYY-MM-DD
        const todayStr = new Date().toISOString().split("T")[0];
        const todayAppointments = await Appointment.countDocuments({ date: todayStr });

        res.json({
            stats: {
                totalDoctors,
                totalPatients,
                totalAppointments,
                upcomingAppointments,
                completedAppointments,
                cancelledAppointments,
                todayAppointments
            }
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch admin stats", error: err.message });
    }
});

module.exports = router;