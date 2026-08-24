const mongoose = require("mongoose");

const medicationReminderSchema = new mongoose.Schema({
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
    appointment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Appointment"
    },
    visit: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Visit",
        required: true
    },
    medicineName: {
        type: String,
        required: true
    },
    dosage: {
        type: String,
        required: true
    },
    frequency: {
        type: String,
        required: true
    },
    duration: {
        type: String,
        required: true
    },
    instructions: {
        type: String,
        default: ""
    },
    scheduledTimes: [{
        type: String // e.g. ["09:00", "21:00"]
    }],
    startDate: {
        type: String, // YYYY-MM-DD
        required: true
    },
    endDate: {
        type: String, // YYYY-MM-DD
        required: true
    },
    status: {
        type: String,
        enum: ["active", "completed", "paused"],
        default: "active"
    },
    lastNotifiedDate: {
        type: String,
        default: ""
    }
}, {
    timestamps: true
});

medicationReminderSchema.index({ patient: 1, status: 1 });

module.exports = mongoose.model("MedicationReminder", medicationReminderSchema);
