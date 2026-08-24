require("dotenv").config({ quiet: true });

const cors = require("cors");
const express = require("express");
const mongoose = require("mongoose");

console.log("==================================================");
console.log("🏥 CarePulse Healthcare Platform Backend");
console.log("==================================================");

const userRoutes = require("./routes/userRoutes");
const doctorRoutes = require("./routes/doctorRoutes");
const appointmentRoutes = require("./routes/appointmentRoutes");
const visitRoutes = require("./routes/visitRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const calendarRoutes = require("./routes/calendarRoutes");
const { startBackgroundWorkers } = require("./services/backgroundWorker");

const app = express();

app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

// Root & Health check
app.get("/", (req, res) => {
    res.json({
        name: "CarePulse Healthcare Appointment Manager API",
        status: "healthy",
        version: "2.0.0",
        timestamp: new Date().toISOString()
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        database: mongoose.connection.readyState === 1 ? "connected" : "connecting",
        timestamp: new Date().toISOString()
    });
});

// Mount Routes
app.use("/api/users", userRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/visits", visitRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/calendar", calendarRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
    console.error("Unhandled Application Error:", err);
    res.status(err.statusCode || 500).json({
        message: err.message || "Internal server error",
        error: process.env.NODE_ENV === "development" ? err.stack : undefined
    });
});

// Process Level Safety for unhandled async exceptions
process.on("unhandledRejection", (reason, promise) => {
    console.warn("Handled UnhandledRejection:", reason?.message || reason);
});

process.on("uncaughtException", (err) => {
    console.warn("Handled UncaughtException:", err?.message || err);
});

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// Start listening immediately
const server = app.listen(PORT, () => {
    console.log(`✓ CarePulse API server running on: http://localhost:${PORT}`);
    console.log(`✓ Health endpoint:                 http://localhost:${PORT}/api/health`);
    console.log("⏳ Connecting to MongoDB Atlas...");
});

// Connect to MongoDB with auto-reconnection options
if (!MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined in .env file");
} else {
    mongoose.connect(MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
    })
    .then(() => {
        console.log("✓ MongoDB Atlas connected successfully");
        startBackgroundWorkers();
        console.log("==================================================");
    })
    .catch((err) => {
        console.error("⚠️ Initial MongoDB connection warning:", err.message);
    });
}

module.exports = app;