const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");
const SlotHold = require("../models/SlotHold");

const HOLD_DURATION_MINUTES = 5;

/**
 * Generate all time slots between startTime and endTime based on duration
 */
function generateTimeSlots(startTimeStr, endTimeStr, durationMinutes) {
    const slots = [];
    const [startH, startM] = startTimeStr.split(":").map(Number);
    const [endH, endM] = endTimeStr.split(":").map(Number);

    let currentMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    while (currentMinutes + durationMinutes <= endMinutes) {
        const h = Math.floor(currentMinutes / 60);
        const m = currentMinutes % 60;
        const formattedTime = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        
        const nextH = Math.floor((currentMinutes + durationMinutes) / 60);
        const nextM = (currentMinutes + durationMinutes) % 60;
        const formattedEndTime = `${String(nextH).padStart(2, "0")}:${String(nextM).padStart(2, "0")}`;

        slots.push({
            time: formattedTime,
            endTime: formattedEndTime
        });

        currentMinutes += durationMinutes;
    }

    return slots;
}

/**
 * Get available slots for a doctor on a specific date
 */
async function getDoctorSlots(doctorId, date, currentPatientId = null) {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
        throw new Error("Doctor not found");
    }

    const isLeave = (doctor.leaveDays || []).includes(date);
    if (isLeave) {
        return {
            date,
            isLeaveDay: true,
            message: "Doctor is on leave on this date",
            slots: []
        };
    }

    // Check day of week if configured
    const dateObj = new Date(date + "T00:00:00Z");
    const dayOfWeek = dateObj.getUTCDay(); // 0 is Sunday, 1 is Monday, etc.
    const workingDays = doctor.workingHours.daysOfWeek || [1, 2, 3, 4, 5];
    if (workingDays.length > 0 && !workingDays.includes(dayOfWeek)) {
        return {
            date,
            isWorkingDay: false,
            message: "Doctor does not consult on this day of the week",
            slots: []
        };
    }

    const duration = doctor.slotDuration || 30;
    const rawSlots = generateTimeSlots(
        doctor.workingHours.start || "09:00",
        doctor.workingHours.end || "17:00",
        duration
    );

    // Fetch existing booked appointments on this date
    const bookedAppointments = await Appointment.find({
        doctor: doctor._id,
        date: date,
        status: "booked"
    }).select("time");

    const bookedTimeSet = new Set(bookedAppointments.map(a => a.time));

    // Fetch active slot holds
    const now = new Date();
    const activeHolds = await SlotHold.find({
        doctor: doctor._id,
        date: date,
        status: "active",
        expiresAt: { $gt: now }
    });

    const holdMap = new Map();
    for (const h of activeHolds) {
        holdMap.set(h.time, h);
    }

    const slots = rawSlots.map(slot => {
        const isBooked = bookedTimeSet.has(slot.time);
        const hold = holdMap.get(slot.time);
        
        let available = true;
        let reason = null;
        let isHeldByCurrentPatient = false;
        let holdId = null;
        let holdExpiresAt = null;

        if (isBooked) {
            available = false;
            reason = "Booked";
        } else if (hold) {
            if (currentPatientId && hold.patient.toString() === currentPatientId.toString()) {
                available = true;
                isHeldByCurrentPatient = true;
                holdId = hold._id;
                holdExpiresAt = hold.expiresAt;
            } else {
                available = false;
                reason = "Temporarily held by another patient";
                holdExpiresAt = hold.expiresAt;
            }
        }

        return {
            time: slot.time,
            endTime: slot.endTime,
            available,
            reason,
            isHeldByCurrentPatient,
            holdId,
            holdExpiresAt
        };
    });

    return {
        doctor: {
            id: doctor._id,
            name: doctor.name,
            specialisation: doctor.specialisation,
            workingHours: doctor.workingHours,
            slotDuration: doctor.slotDuration
        },
        date,
        isLeaveDay: false,
        slotDuration: duration,
        slots
    };
}

/**
 * Hold a slot temporarily for 5 minutes
 */
async function holdSlot({ doctorId, date, time, patientId }) {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
        const err = new Error("Doctor not found");
        err.statusCode = 404;
        throw err;
    }

    if ((doctor.leaveDays || []).includes(date)) {
        const err = new Error("Doctor is on leave on this date");
        err.statusCode = 400;
        throw err;
    }

    // Verify slot is within working hours
    const duration = doctor.slotDuration || 30;
    const validSlots = generateTimeSlots(
        doctor.workingHours.start || "09:00",
        doctor.workingHours.end || "17:00",
        duration
    );
    const isValid = validSlots.some(s => s.time === time);
    if (!isValid) {
        const err = new Error("Selected time is not a valid appointment slot");
        err.statusCode = 400;
        throw err;
    }

    // Check if slot is already booked
    const existingBooking = await Appointment.findOne({
        doctor: doctorId,
        date,
        time,
        status: "booked"
    });

    if (existingBooking) {
        const err = new Error("This slot has already been booked by another patient");
        err.statusCode = 409;
        throw err;
    }

    // Check for active hold by another patient
    const now = new Date();
    const existingHold = await SlotHold.findOne({
        doctor: doctorId,
        date,
        time,
        status: "active",
        expiresAt: { $gt: now }
    });

    const expiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60 * 1000);

    if (existingHold) {
        if (existingHold.patient.toString() === patientId.toString()) {
            // Refresh hold
            existingHold.expiresAt = expiresAt;
            await existingHold.save();
            return existingHold;
        } else {
            const err = new Error("This slot is currently held by another patient. Please try another slot or check back shortly.");
            err.statusCode = 409;
            throw err;
        }
    }

    // Release any previous active holds by this same patient for this doctor & date
    await SlotHold.updateMany(
        {
            patient: patientId,
            doctor: doctorId,
            status: "active"
        },
        { status: "released" }
    );

    // Create new hold
    const newHold = new SlotHold({
        doctor: doctorId,
        date,
        time,
        patient: patientId,
        expiresAt,
        status: "active"
    });

    await newHold.save();
    return newHold;
}

/**
 * Release a hold explicitly
 */
async function releaseHold(holdId, patientId) {
    const hold = await SlotHold.findOne({ _id: holdId, patient: patientId });
    if (hold) {
        hold.status = "released";
        await hold.save();
    }
    return { message: "Hold released successfully" };
}

/**
 * Clean up expired holds in background
 */
async function cleanupExpiredHolds() {
    const now = new Date();
    const result = await SlotHold.deleteMany({
        $or: [
            { expiresAt: { $lte: now } },
            { status: { $in: ["released", "converted"] } }
        ]
    });
    return result.deletedCount || 0;
}

module.exports = {
    generateTimeSlots,
    getDoctorSlots,
    holdSlot,
    releaseHold,
    cleanupExpiredHolds,
    HOLD_DURATION_MINUTES
};
