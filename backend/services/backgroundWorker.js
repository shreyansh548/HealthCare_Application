const cron = (() => {
    try {
        return require("node-cron");
    } catch {
        return null;
    }
})();

const { cleanupExpiredHolds } = require("./slotService");
const { retryFailedNotifications, sendNotification } = require("./emailService");
const MedicationReminder = require("../models/MedicationReminder");
const Appointment = require("../models/Appointment");
const Notification = require("../models/Notification");

/**
 * Process daily medication reminders
 */
async function processMedicationReminders() {
    try {
        const todayStr = new Date().toISOString().split("T")[0];

        // 1. Mark completed reminders where endDate has passed
        await MedicationReminder.updateMany(
            { status: "active", endDate: { $lt: todayStr } },
            { status: "completed" }
        );

        // 2. Find active reminders due today that haven't been notified today
        const activeReminders = await MedicationReminder.find({
            status: "active",
            startDate: { $lte: todayStr },
            endDate: { $gte: todayStr },
            lastNotifiedDate: { $ne: todayStr }
        }).populate("patient", "name email");

        for (const rem of activeReminders) {
            if (!rem.patient) continue;

            const subject = `💊 Daily Medication Reminder: ${rem.medicineName}`;
            const message = `Hello ${rem.patient.name},\n\nThis is your scheduled medication reminder for today (${todayStr}):\n\n• Medicine: ${rem.medicineName}\n• Dosage: ${rem.dosage}\n• Frequency: ${rem.frequency}\n• Instructions: ${rem.instructions || "Take as prescribed"}\n\nPlease take your medication on schedule as directed by your doctor.`;

            await sendNotification({
                userId: rem.patient._id,
                recipientEmail: rem.patient.email,
                subject,
                message,
                type: "medication_reminder"
            });

            rem.lastNotifiedDate = todayStr;
            await rem.save();
        }
    } catch (err) {
        console.error("Error in processMedicationReminders:", err.message);
    }
}

/**
 * Process upcoming appointment reminders (for appointments tomorrow)
 */
async function processAppointmentReminders() {
    try {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = tomorrow.toISOString().split("T")[0];

        const upcomingAppointments = await Appointment.find({
            date: tomorrowStr,
            status: "booked"
        }).populate("patient", "name email").populate("doctor", "name specialisation email");

        for (const appt of upcomingAppointments) {
            if (!appt.patient || !appt.doctor) continue;

            // Check if reminder already sent
            const existingNotif = await Notification.findOne({
                appointment: appt._id,
                type: "appointment_reminder"
            });

            if (existingNotif) continue;

            // Send to Patient
            await sendNotification({
                userId: appt.patient._id,
                recipientEmail: appt.patient.email,
                subject: `⏰ Reminder: Upcoming Appointment Tomorrow with Dr. ${appt.doctor.name}`,
                message: `Hello ${appt.patient.name},\n\nThis is a reminder for your upcoming medical consultation:\n\n• Doctor: Dr. ${appt.doctor.name} (${appt.doctor.specialisation})\n• Date: ${appt.date}\n• Time: ${appt.time}\n\nPlease arrive 10 minutes early. You can view full details in your patient portal.`,
                type: "appointment_reminder",
                appointmentId: appt._id
            });
        }
    } catch (err) {
        console.error("Error in processAppointmentReminders:", err.message);
    }
}

/**
 * Start Background Workers / Cron Jobs
 */
function startBackgroundWorkers() {
    console.log("Initializing background background workers...");

    // Worker 1: Cleanup Expired Slot Holds (Runs every 60 seconds)
    setInterval(async () => {
        try {
            await cleanupExpiredHolds();
        } catch (e) {
            // silent
        }
    }, 60 * 1000);

    // Worker 2: Retry Failed / Pending Email Notifications (Runs every 30 seconds)
    setInterval(async () => {
        try {
            await retryFailedNotifications();
        } catch (e) {
            // silent
        }
    }, 30 * 1000);

    // Worker 3: Medication Reminders & Appointment Reminders (Runs every 5 minutes / scheduled cron)
    setInterval(async () => {
        try {
            await processMedicationReminders();
            await processAppointmentReminders();
        } catch (e) {
            // silent
        }
    }, 5 * 60 * 1000);

    // If node-cron is available, schedule daily morning job at 08:00 AM
    if (cron) {
        cron.schedule("0 8 * * *", async () => {
            console.log("[CRON] Running daily morning medication & appointment reminders dispatch...");
            await processMedicationReminders();
            await processAppointmentReminders();
        });
    }

    // Run once on startup
    cleanupExpiredHolds();
    processMedicationReminders();
}

module.exports = {
    startBackgroundWorkers,
    processMedicationReminders,
    processAppointmentReminders
};
