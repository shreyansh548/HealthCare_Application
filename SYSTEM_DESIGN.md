# System Design Document: CarePulse Healthcare Manager

## 1. Overview
CarePulse is an enterprise healthcare appointment and clinical follow-up platform serving three distinct user roles: Patients, Doctors, and Administrators. The architecture is engineered around transactional integrity, resilient background processing, and non-blocking external integrations.

---

## 2. Double-Booking Prevention & Concurrency Control
Double-booking is prevented at two independent layers:
1. **Database-Level Constraint**: A compound index `{ doctor: 1, date: 1, time: 1, status: 1 }` in MongoDB ensures no two active `booked` records can exist for the same doctor at the identical time slot.
2. **Atomic Verification**: During appointment creation, an atomic read-and-lock query checks for existing active bookings. If another transaction books the slot in the interim, the database returns an explicit `11000` duplicate key or HTTP `409 Conflict` status with a user-friendly error message, guaranteeing zero race conditions.

---

## 3. Temporary Slot Hold Mechanism
To streamline the multi-step booking process:
- Selecting an available slot generates a temporary `SlotHold` document with an expiration timestamp (`expiresAt = now + 5 minutes`).
- MongoDB TTL indexing automatically expires unconfirmed holds, while an in-memory background worker purges released holds every 60 seconds.
- Competing patients see held slots as temporarily unavailable with a live countdown timer. If the holding patient cancels or exceeds 5 minutes, the slot instantly unlocks without locking out other patients permanently.

---

## 4. Doctor Leave Conflict Handling
When an administrator marks a doctor on leave for a date:
1. The date is appended to the doctor's `leaveDays` array, blocking all new slot reservations.
2. The system executes a bulk transition query finding all active `booked` appointments for that date.
3. Appointments transition to `affected_by_leave` status with recorded cancellation reasons (preserving audit history without destructive deletions).
4. Google Calendar events are deleted.
5. High-priority email notifications and in-app alerts are dispatched to affected patients with direct one-click rescheduling capabilities.

---

## 5. Notification & Email Failure Resilience
Notification delivery uses a resilient queue model:
- Every notification is recorded in the database with status `PENDING`, `SENT`, `RETRYING`, or `FAILED`.
- Email transmission via Nodemailer runs asynchronously. If the SMTP server is unreachable or rate-limited, the appointment operation succeeds unaffected.
- The notification record captures `errorLog` and increments `retryCount`.
- A background worker polls every 30 seconds to retry failed messages with exponential backoff up to 3 attempts.
- In-app notification feeds remain accessible even if outbound SMTP fails entirely.

---

## 6. LLM Pre-Visit & Post-Visit Failure Handling
The AI integration utilizes Google Gemini models for:
- **Pre-Visit Triage**: Analyzes patient symptoms to determine Urgency (`Low`, `Medium`, `High`), Chief Complaint, and 3 clinical intake questions.
- **Post-Visit Summaries**: Converts clinical notes and multi-medicine prescriptions into empathetic summaries, medication schedules, and follow-up guidance.

**Resilience Architecture**: LLM calls are isolated within `try/catch` wrappers. If the API key is unconfigured, rate-limited, or network fails:
- The appointment creation/completion continues uninterrupted.
- An intelligent rule-based clinical engine extracts chief complaints, evaluates urgency keywords, and provides structured intake questions.
- `aiStatus` is recorded as `completed` or `failed` with diagnostic logs.

---

## 7. Google Calendar Synchronization
- **OAuth 2.0 Integration**: Uses Google APIs with offline refresh tokens stored per user.
- **Bi-Directional Event Lifecycle**: Creates calendar events on booking, updates start/end times on reschedule, and deletes events on cancellation for both patient and doctor.
- **Graceful Degradation**: If Google APIs fail or tokens expire, the appointment operation succeeds, recording `calendarStatus: "failed"` for retry without rolling back database transactions. A built-in sandbox mock mode allows seamless offline testability.

---

## 8. Database & API Design
- **Entities**: `User` (RBAC), `Doctor` (working hours, slot duration, leave days), `Appointment` (symptoms, triage, calendar IDs), `SlotHold` (TTL holds), `Visit` (structured prescriptions, clinical notes, AI summary), `MedicationReminder` (cron-driven schedules), and `Notification` (retry queue).
- **REST API**: Structured REST endpoints protected by JWT Bearer middleware with strict role authorization (`patient`, `doctor`, `admin`).
