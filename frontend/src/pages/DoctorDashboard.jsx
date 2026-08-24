import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { 
    Calendar, 
    Clock, 
    User, 
    Stethoscope, 
    Activity, 
    CheckCircle2, 
    XCircle, 
    AlertTriangle, 
    FileText, 
    Pill, 
    Plus, 
    Trash2, 
    Sparkles, 
    CheckSquare, 
    Square, 
    ChevronRight,
    Search,
    X,
    CalendarOff
} from "lucide-react";

export default function DoctorDashboard() {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [doctorProfile, setDoctorProfile] = useState(null);
    const [appointments, setAppointments] = useState([]);
    const [pastVisits, setPastVisits] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);

    const [activeTab, setActiveTab] = useState("appointments"); // appointments, completed_visits, leave_schedule, notifications, profile
    const [mobileOpen, setMobileOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedDate, setSelectedDate] = useState("");
    const [loading, setLoading] = useState(true);

    // Selected Appointment Consultation Workspace
    const [selectedAppt, setSelectedAppt] = useState(null);
    const [checkedQuestions, setCheckedQuestions] = useState({});

    // Visit Notes & Prescription Builder Form
    const [diagnosis, setDiagnosis] = useState("");
    const [clinicalNotes, setClinicalNotes] = useState("");
    const [prescriptions, setPrescriptions] = useState([
        { medicineName: "", dosage: "", frequency: "Twice a day", duration: "5 days", instructions: "Take after meals" }
    ]);
    const [testsInput, setTestsInput] = useState("");
    const [followUp, setFollowUp] = useState("");
    const [submittingVisit, setSubmittingVisit] = useState(false);
    const [visitMessage, setVisitMessage] = useState("");
    const [visitError, setVisitError] = useState("");

    useEffect(() => {
        const token = localStorage.getItem("token");
        const savedUser = localStorage.getItem("user");

        if (!token || !savedUser) {
            navigate("/login");
            return;
        }

        try {
            const parsedUser = JSON.parse(savedUser);
            if (parsedUser.role !== "doctor") {
                navigate(`/${parsedUser.role}`);
                return;
            }
            setUser(parsedUser);
        } catch (e) {
            navigate("/login");
            return;
        }

        loadDoctorData();
    }, []);

    const loadDoctorData = async () => {
        setLoading(true);
        try {
            const [apptRes, visitRes, profileRes, notifRes] = await Promise.all([
                api.get("/appointments/doctor"),
                api.get("/visits/doctor"),
                api.get("/users/profile"),
                api.get("/notifications/my")
            ]);

            setAppointments(apptRes.data.appointments || []);
            setPastVisits(visitRes.data.visits || []);
            setDoctorProfile(profileRes.data.doctor || null);
            setNotifications(notifRes.data.notifications || []);
            setUnreadNotifCount(notifRes.data.unreadCount || 0);
        } catch (err) {
            console.error("Error loading doctor dashboard data:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    };

    // Open Consultation Workspace
    const openConsultation = (appt) => {
        setSelectedAppt(appt);
        setCheckedQuestions({});
        setDiagnosis("");
        setClinicalNotes("");
        setPrescriptions([
            { medicineName: "", dosage: "500mg", frequency: "Twice a day", duration: "5 days", instructions: "Take after meals" }
        ]);
        setTestsInput("");
        setFollowUp("Rest and monitor symptoms. Return if fever or discomfort persists.");
        setVisitMessage("");
        setVisitError("");
    };

    // Dynamic Prescription Row Helpers
    const addPrescriptionRow = () => {
        setPrescriptions([
            ...prescriptions,
            { medicineName: "", dosage: "1 dose", frequency: "Twice a day", duration: "5 days", instructions: "Take after meals" }
        ]);
    };

    const updatePrescriptionRow = (index, field, value) => {
        const updated = [...prescriptions];
        updated[index][field] = value;
        setPrescriptions(updated);
    };

    const removePrescriptionRow = (index) => {
        if (prescriptions.length === 1) return;
        setPrescriptions(prescriptions.filter((_, i) => i !== index));
    };

    // Toggle Checklist for Suggested Questions
    const toggleQuestionCheck = (idx) => {
        setCheckedQuestions(prev => ({
            ...prev,
            [idx]: !prev[idx]
        }));
    };

    // Save Visit & Generate Patient AI Summary
    const handleSaveVisit = async (e) => {
        e.preventDefault();
        if (!diagnosis.trim()) {
            setVisitError("Diagnosis is required before completing consultation.");
            return;
        }

        setSubmittingVisit(true);
        setVisitError("");
        setVisitMessage("");

        const validPrescriptions = prescriptions.filter(p => p.medicineName.trim() !== "");
        const testsArray = testsInput.split(",").map(t => t.trim()).filter(Boolean);

        try {
            await api.post("/visits", {
                appointmentId: selectedAppt._id,
                diagnosis: diagnosis.trim(),
                clinicalNotes: clinicalNotes.trim(),
                prescriptions: validPrescriptions,
                tests: testsArray,
                followUpInstructions: followUp.trim()
            });

            setVisitMessage("✓ Consultation notes saved, AI patient summary generated, and medication reminders scheduled!");
            setTimeout(() => {
                setSelectedAppt(null);
                loadDoctorData();
                setActiveTab("completed_visits");
            }, 1600);
        } catch (err) {
            setVisitError(err.response?.data?.message || "Failed to save visit notes. Please try again.");
        } finally {
            setSubmittingVisit(false);
        }
    };

    // Filter appointments
    const filteredAppointments = appointments.filter(a => {
        const matchesStatus = statusFilter === "all" || a.status === statusFilter;
        const matchesDate = !selectedDate || a.date === selectedDate;
        const matchesQuery = !searchQuery || 
            (a.patient?.name && a.patient.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (a.patient?.email && a.patient.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (a.symptoms?.mainSymptoms && a.symptoms.mainSymptoms.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchesStatus && matchesDate && matchesQuery;
    });

    const todayStr = new Date().toISOString().split("T")[0];
    const todayAppointmentsCount = appointments.filter(a => a.date === todayStr && a.status === "booked").length;

    return (
        <div className="app-container">
            {/* Sidebar Navigation */}
            <Sidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                role="doctor"
                user={user}
                unreadCount={unreadNotifCount}
                onLogout={handleLogout}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
            />

            <div className="main-wrapper">
                {/* Top Header */}
                <Header
                    pageTitle={
                        activeTab === "appointments" ? "Consultation Queue" :
                        activeTab === "completed_visits" ? "Completed Visits & Notes" :
                        activeTab === "leave_schedule" ? "My Leave Schedule" :
                        activeTab === "notifications" ? "Notifications" : "Doctor Profile"
                    }
                    role="doctor"
                    user={user}
                    notifications={notifications}
                    unreadCount={unreadNotifCount}
                    onOpenNotificationsTab={() => setActiveTab("notifications")}
                    onRefresh={loadDoctorData}
                    onToggleMobile={() => setMobileOpen(!mobileOpen)}
                    onLogout={handleLogout}
                />

                <main className="main-content-scroll animate-fade-in">
                    {/* Welcome Banner */}
                    <div className="greeting-section">
                        <h1 className="greeting-title">
                            Dr. {doctorProfile?.name?.replace(/^Dr\.\s*/i, "") || user?.name || "Physician"} 🩺
                        </h1>
                        <p className="greeting-subtitle">
                            {doctorProfile?.specialisation || "Medical Specialist"} • Consulting Hours: {doctorProfile?.workingHours?.start} - {doctorProfile?.workingHours?.end} ({doctorProfile?.slotDuration || 30} min slots)
                        </p>
                    </div>

                    {/* Stat Cards */}
                    <section className="stats-grid-4">
                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-blue">
                                <Calendar size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{todayAppointmentsCount}</span>
                                <span className="stat-label-text">Today's Schedule</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-amber">
                                <Clock size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{appointments.filter(a => a.status === "booked").length}</span>
                                <span className="stat-label-text">Upcoming Consultations</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-emerald">
                                <CheckCircle2 size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{appointments.filter(a => a.status === "completed").length}</span>
                                <span className="stat-label-text">Completed Visits</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-purple">
                                <User size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{appointments.length}</span>
                                <span className="stat-label-text">Total Consultations</span>
                            </div>
                        </div>
                    </section>

                    {/* ==========================================================
                        TAB 1: CONSULTATION QUEUE
                        ========================================================== */}
                    {activeTab === "appointments" && (
                        <div>
                            {/* Search & Filter Controls */}
                            <div className="search-filter-container">
                                <div className="search-input-box">
                                    <Search size={18} className="search-input-icon" />
                                    <input
                                        type="text"
                                        className="search-text-input"
                                        placeholder="Search patient name, email, or symptoms..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                </div>

                                <input
                                    type="date"
                                    className="filter-select"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                />

                                <select
                                    className="filter-select"
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="booked">Booked (Upcoming)</option>
                                    <option value="completed">Completed</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>

                                {selectedDate && (
                                    <button className="btn btn-secondary" onClick={() => setSelectedDate("")}>
                                        Clear Date
                                    </button>
                                )}
                            </div>

                            {/* Appointments List */}
                            <div className="appointments-feed">
                                {filteredAppointments.map((appt) => (
                                    <div key={appt._id} className="appointment-card">
                                        <div className="appt-card-top-row">
                                            <div className="appt-doc-profile-box">
                                                <div className="appt-doc-avatar">
                                                    {appt.patient?.name?.charAt(0) || "P"}
                                                </div>
                                                <div className="appt-doc-info-block">
                                                    <h3 className="appt-doc-title">{appt.patient?.name || "Patient"}</h3>
                                                    <span className="appt-doc-spec-sub">{appt.patient?.email} • Phone: {appt.patient?.phone || "N/A"}</span>
                                                </div>
                                            </div>

                                            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                                <span className={`status-chip status-${appt.status}`}>
                                                    {appt.status}
                                                </span>
                                                {appt.urgency && (
                                                    <span className={`urgency-badge urgency-${appt.urgency.toLowerCase()}`}>
                                                        Urgency: {appt.urgency}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="appt-card-grid">
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Date</span>
                                                <span className="appt-cell-value">📅 {appt.date}</span>
                                            </div>
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Time Slot</span>
                                                <span className="appt-cell-value">⏰ {appt.time} - {appt.endTime || "30m"}</span>
                                            </div>
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Chief Complaint</span>
                                                <span className="appt-cell-value">{appt.chiefComplaint || appt.symptoms?.mainSymptoms || "Consultation"}</span>
                                            </div>
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Reported Severity</span>
                                                <span className="appt-cell-value">{appt.symptoms?.severity || "Moderate"} ({appt.symptoms?.duration || "N/A"})</span>
                                            </div>
                                        </div>

                                        {/* AI Pre-Consultation Summary Card for Doctor */}
                                        <div className="ai-intake-card">
                                            <div className="ai-intake-header">
                                                <Sparkles size={16} />
                                                <span>AI Pre-Consultation Triage & Clinical Questions</span>
                                            </div>
                                            <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", margin: 0 }}>
                                                <strong>Reported Symptoms:</strong> {appt.symptoms?.rawText || appt.symptoms?.mainSymptoms}
                                            </p>
                                            {appt.suggestedQuestions && appt.suggestedQuestions.length > 0 && (
                                                <div style={{ marginTop: "0.4rem" }}>
                                                    <strong style={{ fontSize: "0.78rem", color: "var(--primary-800)" }}>Recommended Intake Questions:</strong>
                                                    <ol className="ai-questions-list">
                                                        {appt.suggestedQuestions.map((q, idx) => (
                                                            <li key={idx}>{q}</li>
                                                        ))}
                                                    </ol>
                                                </div>
                                            )}
                                        </div>

                                        {/* Action Bar */}
                                        <div className="appt-card-bottom-actions">
                                            {appt.status === "booked" ? (
                                                <button
                                                    className="btn btn-primary"
                                                    onClick={() => openConsultation(appt)}
                                                >
                                                    <Stethoscope size={16} /> Start Consultation & Add Notes
                                                </button>
                                            ) : appt.status === "completed" ? (
                                                <span style={{ fontSize: "0.85rem", color: "var(--emerald-700)", display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: "600" }}>
                                                    <CheckCircle2 size={16} /> Consultation Completed
                                                </span>
                                            ) : (
                                                <span style={{ fontSize: "0.85rem", color: "var(--rose-600)", fontWeight: "500" }}>
                                                    Cancelled: {appt.cancelReason || "By user"}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}

                                {filteredAppointments.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <Calendar size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Appointments In Queue</h3>
                                        <p style={{ color: "var(--slate-500)" }}>No appointments match your filter criteria.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 2: COMPLETED VISITS & CLINICAL NOTES
                        ========================================================== */}
                    {activeTab === "completed_visits" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Completed Consultations Archive</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Historical clinical records, diagnoses, and generated patient summaries.
                                    </p>
                                </div>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                                {pastVisits.map((v) => (
                                    <div key={v._id} className="record-card">
                                        <div className="appt-card-top-row">
                                            <div>
                                                <h3 style={{ fontSize: "1.1rem", color: "var(--slate-900)" }}>
                                                    Patient: {v.patient?.name}
                                                </h3>
                                                <span style={{ fontSize: "0.82rem", color: "var(--slate-500)" }}>
                                                    {v.patient?.email} • Date: {v.appointment?.date} at {v.appointment?.time}
                                                </span>
                                            </div>

                                            <span className="badge badge-emerald" style={{ fontSize: "0.85rem" }}>
                                                Diagnosis: {v.diagnosis}
                                            </span>
                                        </div>

                                        {v.clinicalNotes && (
                                            <div style={{ background: "var(--slate-50)", padding: "1rem 1.25rem", borderRadius: "var(--radius-md)", border: "1px solid var(--border-light)" }}>
                                                <strong style={{ fontSize: "0.78rem", textTransform: "uppercase", color: "var(--slate-500)", display: "block", marginBottom: "0.25rem" }}>
                                                    Clinical Notes
                                                </strong>
                                                <p style={{ fontSize: "0.875rem", color: "var(--slate-800)", margin: 0 }}>
                                                    {v.clinicalNotes}
                                                </p>
                                            </div>
                                        )}

                                        {v.prescriptions && v.prescriptions.length > 0 && (
                                            <div>
                                                <h4 style={{ fontSize: "0.95rem", marginBottom: "0.75rem" }}>Prescribed Medications</h4>
                                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "0.85rem" }}>
                                                    {v.prescriptions.map((p, idx) => (
                                                        <div key={idx} className="prescription-medicine-item">
                                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                                                <span className="prescription-med-name">{p.medicineName}</span>
                                                                <span className="prescription-pill-badge">{p.dosage}</span>
                                                            </div>
                                                            <div style={{ fontSize: "0.8rem", color: "var(--slate-600)" }}>
                                                                <span><strong>Frequency:</strong> {p.frequency}</span> • <span><strong>Duration:</strong> {p.duration}</span>
                                                            </div>
                                                            {p.instructions && (
                                                                <div style={{ fontSize: "0.78rem", color: "var(--slate-500)", fontStyle: "italic" }}>
                                                                    Instructions: {p.instructions}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {pastVisits.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <FileText size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Past Completed Visits</h3>
                                        <p style={{ color: "var(--slate-500)" }}>Completed consultations with clinical summaries will appear here.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 3: MY LEAVE SCHEDULE
                        ========================================================== */}
                    {activeTab === "leave_schedule" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>My Scheduled Leaves</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Dates when patient bookings are blocked and existing slots are safely handled.
                                    </p>
                                </div>
                            </div>

                            <div className="card" style={{ padding: "1.75rem" }}>
                                <h3 style={{ fontSize: "1.05rem", marginBottom: "1rem" }}>Active Leave Dates</h3>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                                    {doctorProfile?.leaveDays && doctorProfile.leaveDays.length > 0 ? (
                                        doctorProfile.leaveDays.map((d, idx) => (
                                            <span key={idx} className="badge badge-amber" style={{ fontSize: "0.85rem", padding: "0.4rem 0.85rem" }}>
                                                🌴 {d}
                                            </span>
                                        ))
                                    ) : (
                                        <p style={{ color: "var(--slate-500)", fontSize: "0.875rem" }}>
                                            You currently have no scheduled leaves on file. Contact hospital admin to register time off.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 4: NOTIFICATIONS
                        ========================================================== */}
                    {activeTab === "notifications" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Doctor Notifications</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Booking confirmations, cancellations, and system updates.
                                    </p>
                                </div>
                            </div>

                            <div className="notification-feed">
                                {notifications.map((n) => (
                                    <div key={n._id} className={`notif-full-item ${!n.isRead ? "unread" : ""}`}>
                                        <div className="stat-icon-wrapper stat-icon-blue" style={{ width: "40px", height: "40px" }}>
                                            <Bell size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <strong style={{ fontSize: "0.95rem", color: "var(--slate-900)" }}>{n.subject}</strong>
                                            <p style={{ fontSize: "0.85rem", color: "var(--slate-600)", margin: 0 }}>{n.body}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* ==========================================================
                CONSULTATION WORKSPACE & PRESCRIPTION BUILDER MODAL
                ========================================================== */}
            {selectedAppt && (
                <div className="modal-backdrop">
                    <div className="modal-dialog-card" style={{ maxWidth: "820px" }}>
                        <div className="modal-header">
                            <div className="modal-title-box">
                                <h3 className="modal-title">Consultation: {selectedAppt.patient?.name}</h3>
                                <span className="modal-subtitle">
                                    Appointment: {selectedAppt.date} at {selectedAppt.time} • Urgency: {selectedAppt.urgency || "Standard"}
                                </span>
                            </div>
                            <button className="modal-close-btn" onClick={() => setSelectedAppt(null)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="modal-body-scroll">
                            {visitError && (
                                <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1.25rem" }}>
                                    {visitError}
                                </div>
                            )}

                            {visitMessage && (
                                <div style={{ padding: "0.75rem 1rem", background: "var(--emerald-50)", border: "1px solid var(--emerald-100)", color: "var(--emerald-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1.25rem" }}>
                                    {visitMessage}
                                </div>
                            )}

                            {/* Pre-Consultation AI Analysis & Question Checklist */}
                            <div className="ai-intake-card" style={{ marginBottom: "1.5rem" }}>
                                <div className="ai-intake-header">
                                    <Sparkles size={16} />
                                    <span>AI Pre-Consultation Triage & Question Checklist</span>
                                </div>
                                <p style={{ fontSize: "0.85rem", color: "var(--slate-800)", margin: "0.25rem 0" }}>
                                    <strong>Reported Symptoms:</strong> {selectedAppt.symptoms?.rawText || selectedAppt.symptoms?.mainSymptoms}
                                </p>

                                {selectedAppt.suggestedQuestions && selectedAppt.suggestedQuestions.length > 0 && (
                                    <div style={{ marginTop: "0.5rem" }}>
                                        <strong style={{ fontSize: "0.78rem", color: "var(--primary-800)", display: "block", marginBottom: "0.35rem" }}>
                                            Clinical Intake Questions (Check as you discuss with patient):
                                        </strong>
                                        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                                            {selectedAppt.suggestedQuestions.map((q, idx) => (
                                                <div
                                                    key={idx}
                                                    style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: checkedQuestions[idx] ? "var(--slate-400)" : "var(--slate-800)", cursor: "pointer", textDecoration: checkedQuestions[idx] ? "line-through" : "none" }}
                                                    onClick={() => toggleQuestionCheck(idx)}
                                                >
                                                    {checkedQuestions[idx] ? <CheckSquare size={16} className="text-emerald-600" /> : <Square size={16} className="text-slate-400" />}
                                                    <span>{q}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Clinical Consultation Form */}
                            <form onSubmit={handleSaveVisit}>
                                <div className="form-group">
                                    <label>Clinical Diagnosis *</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        placeholder="e.g. Stage 1 Essential Hypertension, Acute Bronchitis"
                                        value={diagnosis}
                                        onChange={(e) => setDiagnosis(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Doctor's Clinical Notes</label>
                                    <textarea
                                        className="form-textarea"
                                        placeholder="Detailed clinical findings, vitals, examination notes, and assessment..."
                                        value={clinicalNotes}
                                        onChange={(e) => setClinicalNotes(e.target.value)}
                                        rows={3}
                                    />
                                </div>

                                {/* Dynamic Multi-Medicine Prescription Builder */}
                                <div style={{ marginBottom: "1.5rem" }}>
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                                        <label style={{ fontSize: "0.8125rem", fontWeight: "700", color: "var(--slate-800)" }}>
                                            Prescriptions ({prescriptions.length})
                                        </label>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={addPrescriptionRow}
                                        >
                                            <Plus size={14} /> Add Medicine
                                        </button>
                                    </div>

                                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                        {prescriptions.map((p, idx) => (
                                            <div key={idx} style={{ padding: "0.85rem", background: "var(--slate-50)", border: "1px solid var(--border-light)", borderRadius: "var(--radius-md)", display: "grid", gridTemplateColumns: "1.5fr 1fr 1.2fr 1fr auto", gap: "0.65rem", alignItems: "center" }}>
                                                <input
                                                    type="text"
                                                    className="form-input"
                                                    placeholder="Medicine Name (e.g. Amlodipine)"
                                                    value={p.medicineName}
                                                    onChange={(e) => updatePrescriptionRow(idx, "medicineName", e.target.value)}
                                                    required
                                                />
                                                <input
                                                    type="text"
                                                    className="form-input"
                                                    placeholder="Dosage (5mg)"
                                                    value={p.dosage}
                                                    onChange={(e) => updatePrescriptionRow(idx, "dosage", e.target.value)}
                                                    required
                                                />
                                                <select
                                                    className="form-select"
                                                    value={p.frequency}
                                                    onChange={(e) => updatePrescriptionRow(idx, "frequency", e.target.value)}
                                                >
                                                    <option value="Once daily in morning">Once daily (Morning)</option>
                                                    <option value="Once daily at night">Once daily (Night)</option>
                                                    <option value="Twice a day">Twice a day (12h)</option>
                                                    <option value="Three times a day">Three times a day (8h)</option>
                                                    <option value="As needed">As needed (SOS)</option>
                                                </select>
                                                <input
                                                    type="text"
                                                    className="form-input"
                                                    placeholder="Duration (10 days)"
                                                    value={p.duration}
                                                    onChange={(e) => updatePrescriptionRow(idx, "duration", e.target.value)}
                                                    required
                                                />
                                                <button
                                                    type="button"
                                                    className="btn-ghost"
                                                    style={{ color: "var(--rose-600)", padding: "0.35rem" }}
                                                    onClick={() => removePrescriptionRow(idx)}
                                                    disabled={prescriptions.length === 1}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>Diagnostic Tests Ordered (Comma-separated)</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        placeholder="e.g. Fasting Blood Sugar, Lipid Profile, Chest X-Ray"
                                        value={testsInput}
                                        onChange={(e) => setTestsInput(e.target.value)}
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Follow-up Care & Lifestyle Advice</label>
                                    <textarea
                                        className="form-textarea"
                                        placeholder="e.g. Low sodium diet, hydrate well, review in 2 weeks..."
                                        value={followUp}
                                        onChange={(e) => setFollowUp(e.target.value)}
                                        rows={2}
                                    />
                                </div>

                                <div className="modal-footer" style={{ padding: "1rem 0 0 0", background: "transparent" }}>
                                    <button type="button" className="btn btn-secondary" onClick={() => setSelectedAppt(null)} disabled={submittingVisit}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary" disabled={submittingVisit}>
                                        <Sparkles size={16} />
                                        {submittingVisit ? "Generating AI Summary & Reminders..." : "Save Notes & Generate AI Summary"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}