const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    recipientEmail: {
        type: String,
        default: ""
    },
    subject: {
        type: String,
        default: "Healthcare Notification"
    },
    message: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: [
            "booking_confirmation",
            "appointment_reminder",
            "cancellation",
            "doctor_leave",
            "medication_reminder",
            "general",
            "appointment",
            "leave",
            "reminder"
        ],
        required: true
    },
    appointment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Appointment"
    },
    status: {
        type: String,
        enum: ["PENDING", "SENT", "FAILED", "RETRYING"],
        default: "PENDING"
    },
    retryCount: {
        type: Number,
        default: 0
    },
    maxRetries: {
        type: Number,
        default: 3
    },
    lastAttemptAt: {
        type: Date,
        default: null
    },
    errorLog: {
        type: String,
        default: ""
    },
    read: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
notificationSchema.index({ status: 1, retryCount: 1 });

module.exports = mongoose.model("Notification", notificationSchema);