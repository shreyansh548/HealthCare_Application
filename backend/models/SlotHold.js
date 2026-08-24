const mongoose = require("mongoose");

const slotHoldSchema = new mongoose.Schema({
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
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    expiresAt: {
        type: Date,
        required: true,
        index: { expires: 0 } // TTL index: auto-deleted by MongoDB upon expiration
    },
    status: {
        type: String,
        enum: ["active", "released", "converted"],
        default: "active"
    }
}, {
    timestamps: true
});

slotHoldSchema.index({ doctor: 1, date: 1, time: 1, status: 1 });

module.exports = mongoose.model("SlotHold", slotHoldSchema);
