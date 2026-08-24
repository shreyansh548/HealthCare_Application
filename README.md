# 🏥 CarePulse - Full-Stack Healthcare Appointment & Clinical Follow-up Manager

[![React 19](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express%205-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Google Gemini AI](https://img.shields.io/badge/AI-Google%20Gemini-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![Tests Passing](https://img.shields.io/badge/Tests-100%25%20Passing-success?logo=checkmarx&logoColor=white)](https://github.com/shreyansh548/HealthCare_Application)

A production-ready, full-stack healthcare appointment scheduling and clinical follow-up platform engineered with **React 19 (Vite)**, **Node.js / Express 5**, and **MongoDB Atlas**. Built to deliver seamless clinical workflows across three role-protected portals (**Patient**, **Doctor**, and **Admin**), powered by atomic double-booking prevention, temporary 5-minute slot holds with live countdowns, Google Gemini AI clinical triage & post-visit summaries, background medication reminder dispatchers, resilient email queues, and Google Calendar synchronization.

---

## 📑 Table of Contents
- [✨ Key Features by Role](#-key-features-by-role)
- [🏗️ System Architecture & Data Flow](#️-system-architecture--data-flow)
- [🛡️ System Resilience & Edge-Case Handling](#️-system-resilience--edge-case-handling)
- [🚀 Quickstart & Installation](#-quickstart--installation)
- [⚡ Running the Application (1-Command Launch)](#-running-the-application-1-command-launch)
- [📦 Database Seeding & Demo Credentials](#-database-seeding--demo-credentials)
- [⚙️ Environment Variables (.env)](#️-environment-variables-env)
- [📤 Pushing to GitHub](#-pushing-to-github)
- [🧠 Google Gemini AI Specifications](#-google-gemini-ai-specifications)
- [⏱️ Autonomous Background Schedulers](#️-autonomous-background-schedulers)
- [📡 REST API Reference](#-rest-api-reference)
- [🧪 Automated Test Suite](#-automated-test-suite)
- [📂 Project Directory Structure](#-project-directory-structure)

---

## ✨ Key Features by Role

### 1. 🧑‍⚕️ Patient Portal (`/patient`)
- **Doctor Discovery & Filters**: Filter verified doctors by specialization (*Cardiology, Dermatology, Pediatrics, General Medicine, Orthopedics*) or search by doctor name.
- **Dynamic Slot Generation**: Live computation of available slots based on doctor working hours, break periods, active leaves, existing bookings, and held slots.
- **5-Minute Temporary Slot Hold**: Holds a selected slot for 5 minutes with a live countdown timer (`04:59`) to prevent competing patients from taking it during checkout.
- **AI Symptom Intake**: Structured symptom intake form (*Chief Complaint, Duration, Severity, Notes*) triggering instant AI clinical triage.
- **Appointment Management**: View upcoming and completed consultations with 1-click Rescheduling and Cancellation.
- **Digital Health Records**: Review clinical diagnoses, lab test recommendations, structured multi-medicine prescriptions, and patient-friendly AI post-visit explanations.
- **Medication Schedule Tracker**: Daily interactive checklist of prescribed medications with dosage, frequency, and time schedules.
- **Google Calendar Sync**: 1-click synchronization to add booked appointments directly to Google Calendar.

### 2. 🩺 Doctor Portal (`/doctor`)
- **Consultation Schedule**: Filter appointments by *Today*, *Upcoming*, or *Past Completed* consultations.
- **AI Pre-Visit Clinical Triage**: Instant AI analysis of patient symptoms displaying calculated Urgency Level (`Low`, `Medium`, `High`), Primary Complaint, and 3 suggested clinical intake questions with interactive checkboxes.
- **Clinical Workspace & Prescription Builder**: Dynamic interface to record official diagnoses, detailed clinical notes, recommended lab tests, follow-up instructions, and itemized multi-medicine prescriptions (*Medicine Name, Dosage, Frequency, Duration, Instructions*).
- **AI Post-Visit Summary Generator**: Automatically converts medical notes into plain-language patient summaries and schedules automated daily reminders.
- **Leave Schedule Tracker**: Overview of upcoming approved leave dates and working hours.

### 3. 🛡️ Admin Portal (`/admin`)
- **Doctor Management & Onboarding**: Register new doctors with auto-generated credentials, specializations, customizable shift hours, and slot durations (*15, 30, 45, or 60 mins*).
- **Doctor Leave Scheduling & Conflict Resolution**: Schedule doctor leaves with automated cascading cancellation of conflicting appointments, patient alert notifications, and calendar event removals.
- **Affected Appointments Audit**: Complete audit trail of all appointments impacted by doctor schedule adjustments.
- **Integration Queue Monitor**: Monitor outbound notification delivery statuses (`SENT`, `PENDING`, `RETRYING`, `FAILED`) with manual redelivery triggers.
- **Platform Analytics**: Real-time stats on total doctors, patients, active appointments, and completed consultations.

---

## 🏗️ System Architecture & Data Flow

```
                                  ┌──────────────────────────────────────────────┐
                                  │    CarePulse Frontend (React 19 + Vite)      │
                                  │   • Patient Portal  • Doctor Workspace       │
                                  │   • Admin Dashboard • Slot Hold Countdown    │
                                  └──────────────────────┬───────────────────────┘
                                                         │
                                                         │ REST API / JWT Bearer Auth
                                                         ▼
                                  ┌──────────────────────────────────────────────┐
                                  │          Node.js / Express 5 API             │
                                  │   • RBAC & JWT Authentication                │
                                  │   • Slot Generation Engine (Dynamic)         │
                                  │   • Atomic Double-Booking Guards             │
                                  └───────┬──────────────┬──────────────┬────────┘
                                          │              │              │
                    ┌─────────────────────┘              │              └─────────────────────┐
                    │                                    │                                    │
                    ▼                                    ▼                                    ▼
       ┌─────────────────────────┐         ┌─────────────────────────┐          ┌─────────────────────────┐
       │   MongoDB Atlas Cloud   │         │    Google Gemini AI     │          │ Integrations & Workers  │
       │ • Compound Unique Index │         │ • Pre-Visit Triage      │          │ • Background Workers    │
       │ • TTL Slot Hold Index   │         │ • Post-Visit Summaries  │          │ • Email Retry Queue     │
       │ • Prescriptions & Rx    │         │ • Rule-Based Fallback   │          │ • Google Calendar Sync  │
       └─────────────────────────┘         └─────────────────────────┘          └─────────────────────────┘
```

---

## 🛡️ System Resilience & Edge-Case Handling

| Scenario | System Defense & Solution |
| :--- | :--- |
| **Simultaneous Race Conditions** | Compound unique index `{ doctor: 1, date: 1, time: 1, status: 1 }` + atomic MongoDB transaction controllers. Competing requests receive HTTP `409 Conflict`. |
| **Abandoned Slot Holds** | 5-minute TTL indexing on `SlotHold` collection + 60-second autonomous worker auto-releases unconfirmed slots. |
| **Doctor Leave on Booked Dates** | Cascading leave scheduler updates affected bookings to `affected_by_leave`, notifies patients via email, and clears calendar entries. |
| **Gemini AI Outages / No Key** | Built-in clinical fallback engine evaluates symptoms, scores urgency, and generates triage questions without interrupting bookings. |
| **SMTP Delivery Failures** | Outbound messages are queued in `Notification` records and automatically retried up to 3 times with exponential backoff. |
| **Google Calendar Network Errors** | Graceful degradation: bookings complete successfully and log `calendarStatus: "failed"`, allowing retry. |

---

## 🚀 Quickstart & Installation

### Prerequisites
- **Node.js** (v18 or higher recommended)
- **npm** (v9 or higher)
- **MongoDB Atlas Connection URI** or Local MongoDB instance

### 1. Clone the Repository
```bash
git clone https://github.com/shreyansh548/HealthCare_Application.git
cd HealthCare_Application
```

### 2. Install All Dependencies
Install dependencies for both backend and frontend:
```bash
# Install root/backend dependencies
npm install

# Install frontend dependencies
cd frontend
npm install
cd ..
```

---

## ⚡ Running the Application (1-Command Launch)

Start both the **Express Backend Server** and the **Vite React Frontend** concurrently with a single command from the project root:

```bash
npm run dev
```
*(or `npm start`)*

### Service URLs:
- 🌐 **Frontend Application**: [http://localhost:5173](http://localhost:5173)
- 🔌 **Backend REST API**: [http://localhost:5000](http://localhost:5000)
- 🩺 **API Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)

---

## 📦 Database Seeding & Demo Credentials

Pre-populate the database with realistic doctors, patient profiles, past visits, clinical prescriptions, active medication reminders, and sample notifications:

```bash
npm run seed
```

### Ready-to-Use Demo Accounts:
| Portal | Email | Password | Role / Details |
| :--- | :--- | :--- | :--- |
| **Admin Portal** | `admin@health.com` | `Password123!` | Platform Administrator |
| **Doctor Portal** | `dr.sharma@health.com` | `Password123!` | Dr. Rajesh Sharma (Cardiology) |
| **Doctor Portal** | `dr.chen@health.com` | `Password123!` | Dr. Emily Chen (Dermatology) |
| **Doctor Portal** | `dr.vance@health.com` | `Password123!` | Dr. Marcus Vance (Pediatrics) |
| **Doctor Portal** | `dr.patel@health.com` | `Password123!` | Dr. Priya Patel (General Medicine) |
| **Doctor Portal** | `dr.miller@health.com` | `Password123!` | Dr. David Miller (Orthopedics) |
| **Patient Portal** | `patient.sarah@health.com` | `Password123!` | Sarah Jenkins (Pre-existing records & Rx) |
| **Patient Portal** | `patient.michael@health.com` | `Password123!` | Michael Torres (New Patient) |

---

## ⚙️ Environment Variables (.env)

Create a `.env` file in the project root directory (a pre-configured template is available at `.env.example`):

```env
# Server Port (Default: 5000)
PORT=5000

# MongoDB Connection String (Atlas or Local)
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/healthcare?retryWrites=true&w=majority

# JWT Authentication Secret
JWT_SECRET=healthcare_appointment_manager_secret_2026

# Google Gemini AI API Key (Optional - Clinical rule-based fallback active if omitted)
# Generate a key at: https://aistudio.google.com/
GEMINI_API_KEY=your_gemini_api_key_here

# Outbound Email SMTP Server (Optional - In-App simulation active if omitted)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
EMAIL_FROM="CarePulse Healthcare" <no-reply@carepulse.health>

# Google Calendar OAuth 2.0 (Optional - Sandbox 1-click mode active if omitted)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/calendar/oauth2callback
```

---

## 📤 Pushing to GitHub

To link your local project to your remote GitHub repository and push:

```bash
# 1. Initialize git (if not already initialized)
git init

# 2. Add all project files
git add .

# 3. Commit your changes
git commit -m "feat: complete full-stack healthcare appointment and clinical manager platform"

# 4. Set the main branch
git branch -M main

# 5. Add remote origin
git remote add origin https://github.com/shreyansh548/HealthCare_Application.git

# 6. Push code to GitHub
git push -u origin main
```

> **Note:** `.gitignore` is pre-configured to exclude `node_modules/`, `.env`, build artifacts (`dist/`), and log files.

---

## 🧠 Google Gemini AI Specifications

CarePulse integrates Google Gemini (`@google/genai`) to elevate clinical precision and patient engagement:

### 1. Pre-Visit Symptom Triage Analysis
- **Prompt Formulation**:
  ```
  Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: <symptoms>
  ```
- **Output Schema**:
  ```json
  {
    "urgency": "Low | Medium | High",
    "chiefComplaint": "Concise clinical summary of main issue",
    "suggestedQuestions": [
      "Targeted diagnostic question 1",
      "Targeted diagnostic question 2",
      "Targeted diagnostic question 3"
    ]
  }
  ```

### 2. Post-Visit Patient Summary Generation
- **Prompt Formulation**:
  ```
  Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: <notes>
  ```
- **Output Schema**:
  ```json
  {
    "visitSummary": "Clear, reassuring patient-friendly diagnosis explanation",
    "medicationSchedule": "• Drug A: 1 tablet in morning with food\n• Drug B: 1 capsule at bedtime",
    "followUpSteps": "1. Daily blood pressure logging\n2. Follow-up consultation in 30 days"
  }
  ```

---

## ⏱️ Autonomous Background Schedulers

Upon connecting to MongoDB, the backend automatically initializes four background workers:

1. **Slot Hold Cleaner (Every 60s)**: Automatically sweeps the database and purges expired temporary holds.
2. **Notification Queue Worker (Every 30s)**: Scans pending/failed email notifications and attempts delivery with exponential backoff (up to 3 retries).
3. **Medication Reminder Worker (Every 5 mins & Daily 08:00 AM)**: Dispatches daily morning reminders for all active prescriptions directly to patients.
4. **Appointment Reminder Worker**: Sends reminder notifications to patients with consultations scheduled for tomorrow.

---

## 📡 REST API Reference

### 🔐 Authentication & Users
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/users/register` | Register new patient account | Public |
| `POST` | `/api/users/login` | Authenticate user & receive JWT token | Public |
| `GET` | `/api/users/profile` | Get currently logged-in user profile | Authenticated |
| `GET` | `/api/users/admin/stats` | Retrieve platform-wide statistics | Admin |

### 🩺 Doctors & Schedules
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/doctors` | Search doctors with filters (specialization, query) | Public |
| `GET` | `/api/doctors/:id/slots?date=YYYY-MM-DD` | Compute available open slots for doctor on date | Public |
| `POST` | `/api/doctors` | Provision new doctor account & clinical profile | Admin |
| `PUT` | `/api/doctors/:id` | Update working hours & slot duration (15-60m) | Admin |
| `POST` | `/api/doctors/:id/leave` | Schedule doctor leave (cascades affected bookings) | Admin |
| `DELETE` | `/api/doctors/:id/leave` | Remove scheduled doctor leave | Admin |
| `GET` | `/api/doctors/admin/affected-appointments` | Audit all bookings impacted by doctor leaves | Admin |

### 📅 Appointments & Slot Holds
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/appointments/hold-slot` | Place temporary 5-minute hold on a slot | Patient |
| `DELETE` | `/api/appointments/release-hold/:id` | Release temporary slot hold | Patient |
| `POST` | `/api/appointments` | Book appointment with AI triage & concurrency guard | Patient |
| `GET` | `/api/appointments/my` | Retrieve patient's appointment history | Patient |
| `GET` | `/api/appointments/doctor` | Retrieve doctor's consultation schedule | Doctor |
| `PUT` | `/api/appointments/:id/reschedule` | Reschedule an existing appointment | Patient / Doctor |
| `DELETE` | `/api/appointments/:id` | Cancel appointment & send cancellation notice | Patient / Doctor |

### 📋 Clinical Visits & Prescriptions
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/visits` | Save clinical diagnosis, prescriptions & AI summary | Doctor |
| `GET` | `/api/visits/my` | Patient retrieves consultation summaries & Rx | Patient |
| `GET` | `/api/visits/reminders/my` | Patient retrieves active medication reminders | Patient |
| `GET` | `/api/visits/doctor` | Doctor retrieves past clinical notes | Doctor |

### 🔔 Notifications & Calendar
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/notifications/my` | Get in-app notification inbox | Authenticated |
| `PUT` | `/api/notifications/mark-all-read` | Mark all notifications as read | Authenticated |
| `GET` | `/api/notifications/all` | Inspect notification delivery retry queue | Admin |
| `POST` | `/api/notifications/process-retries` | Trigger manual delivery retry of queue | Admin |
| `GET` | `/api/calendar/status` | Retrieve Google Calendar sync status | Authenticated |
| `POST` | `/api/calendar/connect-mock` | Connect Google Calendar in sandbox mode | Authenticated |

---

## 🧪 Automated Test Suite

CarePulse comes with a comprehensive suite of unit, integration, and concurrency tests.

### Run System Integration Tests
```bash
npm test
```
**Test Coverage Includes:**
- ✅ Slot generation across custom working hours and variable slot durations.
- ✅ 5-minute temporary slot hold countdown & automated TTL release.
- ✅ Atomic double-booking prevention under simultaneous concurrent bookings (HTTP 409).
- ✅ Doctor leave impact resolution & patient email notifications.
- ✅ AI pre-visit urgency scoring & clinical triage fallback engine resilience.

### Run End-to-End API Validation
```bash
npm run test:e2e
```
Validates the complete 8-phase HTTP API lifecycle across Patient, Doctor, and Admin workflows.

---

## 📂 Project Directory Structure

```text
Healthcare-Appointment-Manager/
├── backend/
│   ├── config/             # Database connection & configurations
│   ├── controllers/        # Express route controllers & business logic
│   │   ├── appointmentController.js
│   │   ├── doctorController.js
│   │   ├── notificationController.js
│   │   ├── userController.js
│   │   └── visitController.js
│   ├── middleware/         # Auth, RBAC & error handling middleware
│   ├── models/             # Mongoose schemas (User, Doctor, Appointment, Visit, etc.)
│   ├── routes/             # REST API route declarations
│   ├── seed/               # Database seeding script & demo fixtures
│   ├── services/           # AI engine, slot generator, calendar & email services
│   ├── tests/              # System integration & E2E API test suites
│   └── server.js           # Express server entrypoint & background workers
├── frontend/
│   ├── public/             # Static public assets
│   ├── src/
│   │   ├── assets/         # Icons & image assets
│   │   ├── components/     # Reusable UI components (Modals, Nav, Alerts)
│   │   ├── pages/          # Full-featured portal pages
│   │   │   ├── AdminDashboard.jsx
│   │   │   ├── DoctorDashboard.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── PatientDashboard.jsx
│   │   │   └── Register.jsx
│   │   ├── api.js          # Centralized Axios API client & interceptors
│   │   ├── App.css         # Complete design system & component styles
│   │   ├── index.css       # Tailwind & custom CSS tokens
│   │   └── main.jsx        # React application root
│   ├── index.html          # HTML entrypoint
│   └── vite.config.js      # Vite build & dev server configuration
├── .env.example            # Environment configuration template
├── .gitignore              # Git ignore rules for node_modules, .env, dist
├── package.json            # Root scripts & full-stack orchestrator
└── README.md               # Complete platform documentation
```

---

## 📄 License
This project is licensed under the [ISC License](file:///f:/Healthcare-Appointment-Manager/LICENSE).
