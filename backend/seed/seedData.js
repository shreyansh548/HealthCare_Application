require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");
const Visit = require("../models/Visit");
const MedicationReminder = require("../models/MedicationReminder");
const Notification = require("../models/Notification");
const SlotHold = require("../models/SlotHold");

async function seedDatabase() {
    try {
        console.log("Connecting to MongoDB for seeding...");
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB.");

        // Clear existing collections
        console.log("Clearing existing data...");
        await User.deleteMany({});
        await Doctor.deleteMany({});
        await Appointment.deleteMany({});
        await Visit.deleteMany({});
        await MedicationReminder.deleteMany({});
        await Notification.deleteMany({});
        await SlotHold.deleteMany({});

        const hashedPassword = await bcrypt.hash("Password123!", 10);

        // 1. Create Admin
        console.log("Creating Admin account...");
        const admin = await User.create({
            name: "Platform Administrator",
            email: "admin@health.com",
            password: hashedPassword,
            role: "admin",
            phone: "+1-800-555-0100"
        });

        // 2. Create Doctors & User Accounts
        console.log("Creating Doctors...");
        const doctorsData = [
            {
                name: "Dr. Rajesh Sharma",
                email: "dr.sharma@health.com",
                specialisation: "Cardiology",
                qualification: "MBBS, MD, DM (Cardiology)",
                experience: 14,
                bio: "Senior Consultant Cardiologist specializing in preventive cardiology, coronary artery disease management, and cardiac wellness.",
                workingHours: { start: "09:00", end: "16:00", daysOfWeek: [1, 2, 3, 4, 5] },
                slotDuration: 30,
                leaveDays: ["2026-08-30"]
            },
            {
                name: "Dr. Emily Chen",
                email: "dr.chen@health.com",
                specialisation: "Dermatology",
                qualification: "MD (Dermatology & Venereology), FAAD",
                experience: 9,
                bio: "Board-certified dermatologist focusing on inflammatory skin conditions, acne management, and cosmetic dermatology.",
                workingHours: { start: "10:00", end: "17:00", daysOfWeek: [1, 2, 3, 4, 5] },
                slotDuration: 30,
                leaveDays: []
            },
            {
                name: "Dr. Marcus Vance",
                email: "dr.vance@health.com",
                specialisation: "Pediatrics",
                qualification: "MD (Pediatrics), DCH",
                experience: 12,
                bio: "Compassionate pediatrician dedicated to newborn care, adolescent health, developmental monitoring, and childhood immunizations.",
                workingHours: { start: "08:30", end: "15:30", daysOfWeek: [1, 2, 3, 4, 5] },
                slotDuration: 30,
                leaveDays: ["2026-08-28"]
            },
            {
                name: "Dr. Priya Patel",
                email: "dr.patel@health.com",
                specialisation: "General Medicine",
                qualification: "MBBS, MD (Internal Medicine)",
                experience: 8,
                bio: "Primary care physician focusing on holistic lifestyle medicine, chronic disease management (hypertension/diabetes), and acute diagnostics.",
                workingHours: { start: "09:00", end: "17:30", daysOfWeek: [1, 2, 3, 4, 5] },
                slotDuration: 30,
                leaveDays: []
            },
            {
                name: "Dr. David Miller",
                email: "dr.miller@health.com",
                specialisation: "Orthopedics",
                qualification: "MS (Orthopedics), MCh",
                experience: 16,
                bio: "Orthopedic surgeon specializing in sports injuries, joint preservation, knee arthroscopy, and spine rehabilitation.",
                workingHours: { start: "11:00", end: "17:00", daysOfWeek: [1, 2, 3, 4, 5] },
                slotDuration: 45,
                leaveDays: []
            }
        ];

        const createdDoctors = [];
        for (const doc of doctorsData) {
            const docUser = await User.create({
                name: doc.name,
                email: doc.email,
                password: hashedPassword,
                role: "doctor",
                phone: "+1-555-DOCS"
            });

            const doctorRecord = await Doctor.create({
                user: docUser._id,
                name: doc.name,
                email: doc.email,
                specialisation: doc.specialisation,
                qualification: doc.qualification,
                experience: doc.experience,
                bio: doc.bio,
                workingHours: doc.workingHours,
                slotDuration: doc.slotDuration,
                leaveDays: doc.leaveDays,
                isActive: true
            });

            createdDoctors.push(doctorRecord);
        }

        // 3. Create Patients
        console.log("Creating Patients...");
        const patient1 = await User.create({
            name: "Sarah Jenkins",
            email: "patient.sarah@health.com",
            password: hashedPassword,
            role: "patient",
            phone: "+1-555-0192"
        });

        const patient2 = await User.create({
            name: "Michael Torres",
            email: "patient.michael@health.com",
            password: hashedPassword,
            role: "patient",
            phone: "+1-555-0184"
        });

        // 4. Create Pre-seeded Appointments
        console.log("Creating sample appointments...");
        const drSharma = createdDoctors[0];
        const drPatel = createdDoctors[3];

        // Upcoming appointment for Sarah with Dr. Sharma
        const upcomingAppt = await Appointment.create({
            patient: patient1._id,
            doctor: drSharma._id,
            date: "2026-08-25",
            time: "10:00",
            endTime: "10:30",
            duration: 30,
            symptoms: {
                mainSymptoms: "Mild chest tightness and elevated resting pulse after light workouts.",
                duration: "4 days",
                severity: "Moderate",
                additionalInfo: "No shortness of breath. Family history of mild hypertension.",
                rawText: "Mild chest tightness and elevated resting pulse after light workouts. Duration: 4 days. Severity: Moderate."
            },
            urgency: "Medium",
            chiefComplaint: "Mild chest tightness and elevated resting pulse after exertion",
            suggestedQuestions: [
                "Does the chest tightness radiate towards your left arm, jaw, or shoulder blade?",
                "Have you noticed any shortness of breath or dizziness when your heart rate spikes?",
                "Are you currently consuming high caffeine or under recent acute stress?"
            ],
            aiStatus: "completed",
            status: "booked"
        });

        // Completed appointment for Sarah with Dr. Patel
        const completedAppt = await Appointment.create({
            patient: patient1._id,
            doctor: drPatel._id,
            date: "2026-08-15",
            time: "11:00",
            endTime: "11:30",
            duration: 30,
            symptoms: {
                mainSymptoms: "Persistent afternoon fatigue, headaches, and fluctuating blood pressure.",
                duration: "2 weeks",
                severity: "Moderate",
                additionalInfo: "Sleep pattern is regular but waking up feeling tired.",
                rawText: "Persistent afternoon fatigue, headaches, and fluctuating blood pressure."
            },
            urgency: "Medium",
            chiefComplaint: "Persistent fatigue and recurrent tension headaches",
            suggestedQuestions: [
                "How frequently are you checking your blood pressure, and what are the average readings?",
                "Do your headaches improve with hydration or rest?",
                "Have you noticed any visual disturbances or neck stiffness?"
            ],
            aiStatus: "completed",
            status: "completed"
        });

        // 5. Create Visit notes & Prescriptions for Completed Visit
        console.log("Creating clinical visit notes and prescriptions...");
        const visit1 = await Visit.create({
            appointment: completedAppt._id,
            doctor: drPatel._id,
            patient: patient1._id,
            diagnosis: "Stage 1 Essential Hypertension & Tension Cephalea",
            clinicalNotes: "Patient presented with borderline elevated systolic pressures (138/88 mmHg). Cardiovascular exam normal. Advised sodium restriction, stress management, and daily home BP logging.",
            prescriptions: [
                {
                    medicineName: "Amlodipine Besylate",
                    dosage: "5 mg",
                    frequency: "Once daily in the morning",
                    duration: "30 days",
                    instructions: "Take with water every morning before breakfast. Monitor BP."
                },
                {
                    medicineName: "Magnesium Glycinate & B-Complex",
                    dosage: "200 mg",
                    frequency: "Once daily at night",
                    duration: "30 days",
                    instructions: "Take after dinner to support muscle relaxation and restful sleep."
                }
            ],
            medicines: ["Amlodipine Besylate", "Magnesium Glycinate & B-Complex"],
            tests: ["Lipid Profile (Fasting)", "Serum Electrolytes & Creatinine"],
            followUpInstructions: "Follow low-sodium DASH diet. Schedule a follow-up review in 4 weeks with BP log.",
            patientSummary: "Your doctor diagnosed you with mild hypertension (high blood pressure) and tension headaches. Your overall heart sounds and lungs are clear. With proper medication and lifestyle changes, your blood pressure will normalize quickly.",
            aiSummary: {
                visitSummary: "You have been diagnosed with mild high blood pressure (Stage 1 Hypertension) which is contributing to your afternoon headaches and fatigue. Your doctor has started you on a gentle blood pressure medication.",
                medicationSchedule: "• Amlodipine 5mg: Take 1 tablet every morning with water.\n• Magnesium & B-Complex: Take 1 capsule each night after dinner.",
                followUpSteps: "1. Log your morning and evening blood pressure daily.\n2. Complete the ordered fasting blood tests within 10 days.\n3. Return for a follow-up consultation in 4 weeks.",
                rawResponse: "Completed visit summary with clinical clarity."
            },
            aiStatus: "completed"
        });

        // 6. Create Medication Reminders for Sarah
        console.log("Creating medication reminders...");
        await MedicationReminder.create({
            patient: patient1._id,
            doctor: drPatel._id,
            appointment: completedAppt._id,
            visit: visit1._id,
            medicineName: "Amlodipine Besylate 5mg",
            dosage: "5 mg",
            frequency: "Once daily in the morning",
            duration: "30 days",
            instructions: "Take with water every morning before breakfast",
            scheduledTimes: ["08:30"],
            startDate: "2026-08-16",
            endDate: "2026-09-15",
            status: "active"
        });

        await MedicationReminder.create({
            patient: patient1._id,
            doctor: drPatel._id,
            appointment: completedAppt._id,
            visit: visit1._id,
            medicineName: "Magnesium Glycinate & B-Complex",
            dosage: "200 mg",
            frequency: "Once daily at night",
            duration: "30 days",
            instructions: "Take after dinner before bedtime",
            scheduledTimes: ["21:00"],
            startDate: "2026-08-16",
            endDate: "2026-09-15",
            status: "active"
        });

        // 7. Create Sample Notifications
        console.log("Creating notifications...");
        await Notification.create({
            user: patient1._id,
            recipientEmail: patient1.email,
            subject: "✅ Appointment Confirmed with Dr. Rajesh Sharma",
            message: "Your upcoming consultation on 2026-08-25 at 10:00 AM has been confirmed. AI Pre-visit summary generated.",
            type: "booking_confirmation",
            appointment: upcomingAppt._id,
            status: "SENT",
            read: false
        });

        await Notification.create({
            user: patient1._id,
            recipientEmail: patient1.email,
            subject: "💊 Daily Medication Reminder: Amlodipine Besylate",
            message: "Reminder to take Amlodipine Besylate (5 mg) this morning with water.",
            type: "medication_reminder",
            status: "SENT",
            read: false
        });

        await Notification.create({
            user: drSharma.user,
            recipientEmail: drSharma.email,
            subject: "🩺 New Appointment Booked: Sarah Jenkins",
            message: "New patient consultation scheduled for 2026-08-25 at 10:00 AM. Urgency: Medium.",
            type: "booking_confirmation",
            appointment: upcomingAppt._id,
            status: "SENT",
            read: false
        });

        console.log("\n========================================================");
        console.log("✓ SEEDING COMPLETED SUCCESSFULLY!");
        console.log("========================================================");
        console.log("Demo Credentials:");
        console.log("1. Admin Portal:   admin@health.com          / Password123!");
        console.log("2. Doctor Portal:  dr.sharma@health.com      / Password123!");
        console.log("                   dr.chen@health.com        / Password123!");
        console.log("                   dr.vance@health.com       / Password123!");
        console.log("                   dr.patel@health.com       / Password123!");
        console.log("                   dr.miller@health.com      / Password123!");
        console.log("3. Patient Portal: patient.sarah@health.com  / Password123!");
        console.log("                   patient.michael@health.com / Password123!");
        console.log("========================================================\n");

        await mongoose.disconnect();
        process.exit(0);
    } catch (err) {
        console.error("Seeding error:", err);
        process.exit(1);
    }
}

seedDatabase();
