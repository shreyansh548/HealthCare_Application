const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    doctor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Doctor",
        required: true
    },
    date: {
        type: String, // Format: YYYY-MM-DD
        required: true
    },
    time: {
        type: String, // Format: HH:MM
        required: true
    },
    endTime: {
        type: String, // Format: HH:MM
        default: ""
    },
    duration: {
        type: Number, // In minutes
        default: 30
    },
    symptoms: {
        mainSymptoms: {
            type: String,
            default: ""
        },
        duration: {
            type: String,
            default: ""
        },
        severity: {
            type: String,
            enum: ["Mild", "Moderate", "Severe", ""],
            default: ""
        },
        additionalInfo: {
            type: String,
            default: ""
        },
        rawText: {
            type: String,
            default: ""
        }
    },
    urgency: {
        type: String,
        enum: ["Low", "Medium", "High", "low", "medium", "high", null],
        default: null
    },
    chiefComplaint: {
        type: String,
        default: ""
    },
    suggestedQuestions: [{
        type: String
    }],
    aiStatus: {
        type: String,
        enum: ["completed", "failed", "pending", "none"],
        default: "none"
    },
    aiError: {
        type: String,
        default: null
    },
    status: {
        type: String,
        enum: ["booked", "cancelled", "completed", "rescheduled", "affected_by_leave"],
        default: "booked"
    },
    cancelReason: {
        type: String,
        default: ""
    },
    cancelledBy: {
        type: String,
        enum: ["patient", "doctor", "admin", "system", null],
        default: null
    },
    googleCalendarEventIdPatient: {
        type: String,
        default: null
    },
    googleCalendarEventIdDoctor: {
        type: String,
        default: null
    },
    calendarStatus: {
        type: String,
        enum: ["synced", "failed", "not_connected", "deleted", "pending"],
        default: "not_connected"
    }
}, {
    timestamps: true
});

// Compound unique index for double-booking prevention on active bookings
appointmentSchema.index(
    { doctor: 1, date: 1, time: 1, status: 1 }
);

module.exports = mongoose.model("Appointment", appointmentSchema);