const express = require("express");
const Notification = require("../models/Notification");
const authMiddleware = require("../middleware/authMiddleware");
const { retryFailedNotifications } = require("../services/emailService");

const router = express.Router();

/**
 * GET /api/notifications/my
 * Logged-in user fetches their notifications
 */
router.get("/my", authMiddleware, async (req, res) => {
    try {
        const { unreadOnly } = req.query;
        const query = { user: req.user.id };
        if (unreadOnly === "true") {
            query.read = false;
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .limit(50);

        const unreadCount = await Notification.countDocuments({
            user: req.user.id,
            read: false
        });

        res.json({
            count: notifications.length,
            unreadCount,
            notifications
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch notifications", error: err.message });
    }
});

/**
 * PUT /api/notifications/:id/read
 * Mark single notification as read
 */
router.put("/:id/read", authMiddleware, async (req, res) => {
    try {
        const notification = await Notification.findOne({
            _id: req.params.id,
            user: req.user.id
        });

        if (!notification) {
            return res.status(404).json({ message: "Notification not found" });
        }

        notification.read = true;
        await notification.save();

        res.json({
            message: "Notification marked as read",
            notification
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to update notification", error: err.message });
    }
});

/**
 * PUT /api/notifications/mark-all-read
 * Mark all notifications as read for current user
 */
router.put("/mark-all-read", authMiddleware, async (req, res) => {
    try {
        await Notification.updateMany(
            { user: req.user.id, read: false },
            { read: true }
        );

        res.json({ message: "All notifications marked as read" });
    } catch (err) {
        res.status(500).json({ message: "Failed to mark notifications read", error: err.message });
    }
});

/**
 * GET /api/notifications/all
 * Admin views system notification queue and delivery health
 */
router.get("/all", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can access system notification logs" });
        }

        const { status } = req.query;
        const query = {};
        if (status) query.status = status;

        const notifications = await Notification.find(query)
            .populate("user", "name email role")
            .sort({ createdAt: -1 })
            .limit(100);

        const stats = {
            total: await Notification.countDocuments(),
            sent: await Notification.countDocuments({ status: "SENT" }),
            pending: await Notification.countDocuments({ status: "PENDING" }),
            retrying: await Notification.countDocuments({ status: "RETRYING" }),
            failed: await Notification.countDocuments({ status: "FAILED" })
        };

        res.json({
            stats,
            count: notifications.length,
            notifications
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch notification logs", error: err.message });
    }
});

/**
 * POST /api/notifications/process-retries
 * Admin manually triggers immediate retry of pending / retrying notifications
 */
router.post("/process-retries", authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({ message: "Only administrators can trigger notification queue retries" });
        }

        const retried = await retryFailedNotifications();
        res.json({ message: `Notification retry process completed. Attempted redelivery for ${retried} notifications.` });
    } catch (err) {
        res.status(500).json({ message: "Failed to process retries", error: err.message });
    }
});

module.exports = router;