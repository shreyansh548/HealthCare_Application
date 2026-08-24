const express = require("express");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");
const { getAuthUrl, exchangeCodeForTokens } = require("../services/calendarService");

const router = express.Router();

/**
 * GET /api/calendar/auth-url
 * Get OAuth 2.0 URL for Google Calendar connection
 */
router.get("/auth-url", authMiddleware, (req, res) => {
    try {
        const url = getAuthUrl(req.user.id);
        res.json({ url });
    } catch (err) {
        res.status(500).json({ message: "Failed to generate Google Calendar auth URL", error: err.message });
    }
});

/**
 * GET /api/calendar/oauth2callback
 * Google OAuth 2.0 callback endpoint
 */
router.get("/oauth2callback", async (req, res) => {
    try {
        const { code, state } = req.query; // state contains userId
        if (!code || !state) {
            return res.status(400).send("Missing authorization code or user state");
        }

        const user = await User.findById(state);
        if (!user) {
            return res.status(404).send("User account not found");
        }

        const tokens = await exchangeCodeForTokens(code);

        user.googleCalendar = {
            isConnected: true,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiryDate: tokens.expiryDate,
            calendarEmail: tokens.calendarEmail || user.email
        };

        await user.save();

        const redirectPath = user.role === "doctor" ? "/doctor" : user.role === "admin" ? "/admin" : "/patient";
        res.redirect(`http://localhost:5173${redirectPath}?calendar=connected`);
    } catch (err) {
        console.error("OAuth callback error:", err.message);
        res.redirect(`http://localhost:5173/patient?calendar=error`);
    }
});

/**
 * GET /api/calendar/status
 * Check Google Calendar connection status for logged-in user
 */
router.get("/status", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        res.json({
            isConnected: Boolean(user.googleCalendar?.isConnected),
            calendarEmail: user.googleCalendar?.calendarEmail || null
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch calendar status", error: err.message });
    }
});

/**
 * POST /api/calendar/connect-mock
 * 1-click Sandbox Google Calendar connection for test environments
 */
router.post("/connect-mock", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.googleCalendar = {
            isConnected: true,
            accessToken: "mock_access_token_" + Date.now(),
            refreshToken: "mock_refresh_token_" + Date.now(),
            expiryDate: Date.now() + 3600 * 1000,
            calendarEmail: user.email
        };

        await user.save();

        res.json({
            message: "Google Calendar connected successfully in sandbox mode",
            isConnected: true,
            calendarEmail: user.email
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to connect Google Calendar", error: err.message });
    }
});

/**
 * POST /api/calendar/disconnect
 * Disconnect Google Calendar
 */
router.post("/disconnect", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.googleCalendar = {
            isConnected: false,
            accessToken: null,
            refreshToken: null,
            expiryDate: null,
            calendarEmail: null
        };

        await user.save();

        res.json({
            message: "Google Calendar disconnected successfully",
            isConnected: false
        });
    } catch (err) {
        res.status(500).json({ message: "Failed to disconnect Google Calendar", error: err.message });
    }
});

module.exports = router;
