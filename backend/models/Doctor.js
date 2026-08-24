const mongoose = require("mongoose");

const doctorSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: false
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    specialisation: {
        type: String,
        required: true,
        trim: true
    },
    qualification: {
        type: String,
        default: "MBBS, MD"
    },
    experience: {
        type: Number,
        default: 5
    },
    bio: {
        type: String,
        default: "Dedicated healthcare professional providing compassionate and comprehensive care."
    },
    workingHours: {
        start: {
            type: String,
            required: true,
            default: "09:00"
        },
        end: {
            type: String,
            required: true,
            default: "17:00"
        },
        daysOfWeek: {
            type: [Number],
            default: [1, 2, 3, 4, 5] // Monday - Friday
        }
    },
    slotDuration: {
        type: Number,
        required: true,
        default: 30
    },
    leaveDays: [{
        type: String // Format: YYYY-MM-DD
    }],
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Doctor", doctorSchema);