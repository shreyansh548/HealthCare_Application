const mongoose = require("mongoose");

const prescriptionItemSchema = new mongoose.Schema({
    medicineName: {
        type: String,
        required: true,
        trim: true
    },
    dosage: {
        type: String,
        required: true, // e.g., "500mg" or "1 tablet"
        trim: true
    },
    frequency: {
        type: String,
        required: true, // e.g., "Once daily", "Twice a day", "Every 8 hours"
        trim: true
    },
    duration: {
        type: String,
        required: true, // e.g., "5 days", "2 weeks", "30 days"
        trim: true
    },
    instructions: {
        type: String,
        default: "Take after meals",
        trim: true
    }
}, { _id: true });

const visitSchema = new mongoose.Schema({
    appointment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Appointment",
        required: true,
        unique: true
    },
    doctor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Doctor",
        required: true
    },
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    diagnosis: {
        type: String,
        required: true,
        trim: true
    },
    clinicalNotes: {
        type: String,
        default: "",
        trim: true
    },
    prescriptions: [prescriptionItemSchema],
    medicines: [{
        type: String // legacy/simple medicine list fallback
    }],
    tests: [{
        type: String,
        trim: true
    }],
    followUpInstructions: {
        type: String,
        default: "",
        trim: true
    },
    patientSummary: {
        type: String,
        default: ""
    },
    aiSummary: {
        visitSummary: {
            type: String,
            default: ""
        },
        medicationSchedule: {
            type: String,
            default: ""
        },
        followUpSteps: {
            type: String,
            default: ""
        },
        rawResponse: {
            type: String,
            default: ""
        }
    },
    aiStatus: {
        type: String,
        enum: ["completed", "failed", "pending"],
        default: "pending"
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Visit", visitSchema);