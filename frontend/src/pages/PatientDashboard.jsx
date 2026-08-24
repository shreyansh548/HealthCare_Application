import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { 
    Activity, 
    Calendar, 
    Clock, 
    Stethoscope, 
    Pill, 
    FileText, 
    Bell, 
    Search, 
    Plus, 
    CheckCircle2, 
    AlertTriangle, 
    ChevronRight, 
    X, 
    Sparkles, 
    Star, 
    ArrowRight,
    MapPin,
    Check,
    User,
    Mail,
    Phone,
    ShieldCheck,
    CalendarCheck,
    RotateCcw
} from "lucide-react";

export default function PatientDashboard() {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [activeTab, setActiveTab] = useState("dashboard"); // dashboard, find_doctors, appointments, visit_records, prescriptions, reminders, notifications, profile
    const [mobileOpen, setMobileOpen] = useState(false);
    const [loading, setLoading] = useState(true);

    // Platform Data
    const [doctors, setDoctors] = useState([]);
    const [appointments, setAppointments] = useState([]);
    const [visits, setVisits] = useState([]);
    const [reminders, setReminders] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);

    // Search & Filter
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedSpecialty, setSelectedSpecialty] = useState("all");

    // Booking Wizard Modal State
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [selectedDoctor, setSelectedDoctor] = useState(null);
    const [bookingStep, setBookingStep] = useState(1); // 1: Date & Time, 2: Symptoms, 3: Review & Confirm
    const [selectedDate, setSelectedDate] = useState("");
    const [availableSlots, setAvailableSlots] = useState([]);
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [loadingSlots, setLoadingSlots] = useState(false);

    // 5-Minute Slot Hold State & Timer
    const [activeHoldId, setActiveHoldId] = useState(null);
    const [holdExpiresAt, setHoldExpiresAt] = useState(null);
    const [holdRemainingSecs, setHoldRemainingSecs] = useState(0);

    // Symptom Intake Form
    const [symptoms, setSymptoms] = useState({
        mainSymptoms: "",
        duration: "1-3 days",
        severity: "Moderate",
        additionalInfo: ""
    });
    const [bookingSubmitting, setBookingSubmitting] = useState(false);
    const [bookingError, setBookingError] = useState("");

    // Reschedule & Cancel Modal States
    const [showRescheduleModal, setShowRescheduleModal] = useState(false);
    const [rescheduleAppt, setRescheduleAppt] = useState(null);
    const [rescheduleDate, setRescheduleDate] = useState("");
    const [rescheduleSlots, setRescheduleSlots] = useState([]);
    const [rescheduleSlot, setRescheduleSlot] = useState(null);

    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [cancelApptId, setCancelApptId] = useState(null);
    const [cancelReason, setCancelReason] = useState("Personal schedule conflict");

    // Profile Form
    const [profilePhone, setProfilePhone] = useState("");
    const [profileSaving, setProfileSaving] = useState(false);
    const [profileMsg, setProfileMsg] = useState("");

    useEffect(() => {
        const token = localStorage.getItem("token");
        const savedUser = localStorage.getItem("user");

        if (!token || !savedUser) {
            navigate("/login");
            return;
        }

        try {
            const parsedUser = JSON.parse(savedUser);
            if (parsedUser.role !== "patient") {
                navigate(`/${parsedUser.role}`);
                return;
            }
            setUser(parsedUser);
            setProfilePhone(parsedUser.phone || "");
        } catch (e) {
            navigate("/login");
            return;
        }

        loadPatientData();
    }, []);

    // 5-Minute Slot Hold Countdown Interval
    useEffect(() => {
        if (!holdExpiresAt) return;

        const interval = setInterval(() => {
            const diff = Math.floor((new Date(holdExpiresAt) - new Date()) / 1000);
            if (diff <= 0) {
                setHoldRemainingSecs(0);
                setActiveHoldId(null);
                setHoldExpiresAt(null);
                setSelectedSlot(null);
                clearInterval(interval);
                alert("Your 5-minute slot reservation has expired. Please select a time slot again.");
                if (selectedDoctor && selectedDate) {
                    fetchDoctorSlots(selectedDoctor._id, selectedDate);
                }
            } else {
                setHoldRemainingSecs(diff);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [holdExpiresAt, selectedDoctor, selectedDate]);

    const loadPatientData = async () => {
        setLoading(true);
        try {
            const [docRes, apptRes, visitRes, reminderRes, notifRes] = await Promise.all([
                api.get("/doctors"),
                api.get("/appointments/my"),
                api.get("/visits/my"),
                api.get("/visits/reminders/my"),
                api.get("/notifications/my")
            ]);

            setDoctors(docRes.data.doctors || []);
            setAppointments(apptRes.data.appointments || []);
            setVisits(visitRes.data.visits || []);
            setReminders(reminderRes.data.reminders || []);
            setNotifications(notifRes.data.notifications || []);
            setUnreadNotifCount(notifRes.data.unreadCount || 0);
        } catch (err) {
            console.error("Error loading patient portal data:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    };

    // Open Booking Wizard for a Doctor
    const startBooking = (doctor) => {
        setSelectedDoctor(doctor);
        setBookingStep(1);
        setSelectedSlot(null);
        setActiveHoldId(null);
        setHoldExpiresAt(null);
        setBookingError("");

        // Default to a weekday tomorrow
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        if (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1); // skip Sunday
        if (tomorrow.getDay() === 6) tomorrow.setDate(tomorrow.getDate() + 2); // skip Saturday
        const dateStr = tomorrow.toISOString().split("T")[0];
        setSelectedDate(dateStr);

        setShowBookingModal(true);
        fetchDoctorSlots(doctor._id, dateStr);
    };

    const fetchDoctorSlots = async (doctorId, dateStr) => {
        setLoadingSlots(true);
        try {
            const res = await api.get(`/doctors/${doctorId}/slots?date=${dateStr}`);
            setAvailableSlots(res.data.slots || []);
        } catch (err) {
            setAvailableSlots([]);
        } finally {
            setLoadingSlots(false);
        }
    };

    // Hold Slot when clicked
    const handleSelectSlot = async (slot) => {
        if (!slot.available) return;
        setBookingError("");

        try {
            const res = await api.post("/appointments/hold-slot", {
                doctorId: selectedDoctor._id,
                date: selectedDate,
                time: slot.time
            });

            setSelectedSlot(slot);
            setActiveHoldId(res.data.holdId);
            setHoldExpiresAt(res.data.expiresAt);
            setHoldRemainingSecs(300);
        } catch (err) {
            setBookingError(err.response?.data?.message || "Failed to reserve time slot. Please try another slot.");
        }
    };

    // Confirm Final Appointment Booking
    const handleConfirmBooking = async () => {
        setBookingSubmitting(true);
        setBookingError("");

        try {
            await api.post("/appointments", {
                doctorId: selectedDoctor._id,
                date: selectedDate,
                time: selectedSlot.time,
                symptoms: symptoms,
                holdId: activeHoldId
            });

            setShowBookingModal(false);
            setActiveHoldId(null);
            setHoldExpiresAt(null);
            loadPatientData();
            setActiveTab("appointments");
        } catch (err) {
            setBookingError(err.response?.data?.message || "Booking failed. Please check slot availability and try again.");
        } finally {
            setBookingSubmitting(false);
        }
    };

    // Cancel Appointment
    const handleConfirmCancel = async () => {
        if (!cancelApptId) return;
        try {
            await api.delete(`/appointments/${cancelApptId}`, {
                data: { cancelReason }
            });
            setShowCancelDialog(false);
            setCancelApptId(null);
            loadPatientData();
        } catch (err) {
            alert("Failed to cancel appointment: " + (err.response?.data?.message || err.message));
        }
    };

    // Reschedule Appointment
    const handleReschedule = async () => {
        if (!rescheduleSlot) {
            alert("Please select a new time slot.");
            return;
        }
        try {
            await api.put(`/appointments/${rescheduleAppt._id}/reschedule`, {
                date: rescheduleDate,
                time: rescheduleSlot.time
            });
            setShowRescheduleModal(false);
            setRescheduleAppt(null);
            loadPatientData();
        } catch (err) {
            alert("Failed to reschedule: " + (err.response?.data?.message || err.message));
        }
    };

    // Update Profile
    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setProfileSaving(true);
        setProfileMsg("");
        try {
            const res = await api.put("/users/profile", { phone: profilePhone });
            setUser(res.data.user);
            localStorage.setItem("user", JSON.stringify(res.data.user));
            setProfileMsg("✓ Profile contact details updated successfully.");
        } catch (err) {
            setProfileMsg("Failed to update profile.");
        } finally {
            setProfileSaving(false);
        }
    };

    // Filter Doctors
    const filteredDoctors = doctors.filter((doc) => {
        const matchesQuery = 
            doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            doc.specialisation.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSpecialty = selectedSpecialty === "all" || doc.specialisation === selectedSpecialty;
        return matchesQuery && matchesSpecialty;
    });

    const specialtiesList = Array.from(new Set(doctors.map(d => d.specialisation))).filter(Boolean);

    // Next upcoming appointment
    const nextAppointment = appointments.find(a => a.status === "booked");
    const upcomingCount = appointments.filter(a => a.status === "booked").length;
    const completedCount = appointments.filter(a => a.status === "completed").length;

    // Helper to format remaining time
    const formatTime = (secs) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="app-container">
            {/* Sidebar Navigation */}
            <Sidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                role="patient"
                user={user}
                unreadCount={unreadNotifCount}
                onLogout={handleLogout}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
            />

            {/* Main Application Area */}
            <div className="main-wrapper">
                {/* Top Header */}
                <Header
                    pageTitle={
                        activeTab === "dashboard" ? "Patient Overview" :
                        activeTab === "find_doctors" ? "Find Doctors" :
                        activeTab === "appointments" ? "My Appointments" :
                        activeTab === "visit_records" ? "Visit Records & AI Summaries" :
                        activeTab === "prescriptions" ? "Prescriptions" :
                        activeTab === "reminders" ? "Medication Reminders" :
                        activeTab === "notifications" ? "Notifications Center" : "My Profile"
                    }
                    role="patient"
                    user={user}
                    notifications={notifications}
                    unreadCount={unreadNotifCount}
                    onOpenNotificationsTab={() => setActiveTab("notifications")}
                    onRefresh={loadPatientData}
                    onToggleMobile={() => setMobileOpen(!mobileOpen)}
                    onLogout={handleLogout}
                />

                {/* Main Content Area */}
                <main className="main-content-scroll animate-fade-in">
                    {/* ==========================================================
                        TAB 1: DASHBOARD OVERVIEW
                        ========================================================== */}
                    {activeTab === "dashboard" && (
                        <div>
                            {/* Greeting Header */}
                            <section className="greeting-section">
                                <h1 className="greeting-title">
                                    Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, {user?.name?.split(" ")[0] || "Sarah"} 👋
                                </h1>
                                <p className="greeting-subtitle">
                                    Here's an overview of your healthcare schedule, clinical records, and prescriptions.
                                </p>
                            </section>

                            {/* Prominent Next Appointment Card */}
                            {nextAppointment ? (
                                <section className="next-appointment-banner">
                                    <div className="next-appt-left">
                                        <div className="next-appt-icon-box">
                                            <CalendarCheck size={28} />
                                        </div>
                                        <div className="next-appt-info">
                                            <span className="next-appt-tag">Next Scheduled Appointment</span>
                                            <h3 className="next-appt-doc-name">
                                                {nextAppointment.doctor?.name} ({nextAppointment.doctor?.specialisation})
                                            </h3>
                                            <div className="next-appt-meta-row">
                                                <span>📅 {nextAppointment.date}</span>
                                                <span>⏰ {nextAppointment.time} - {nextAppointment.endTime || "30 min"}</span>
                                                <span className={`urgency-badge urgency-${nextAppointment.urgency?.toLowerCase() || "low"}`}>
                                                    Urgency: {nextAppointment.urgency || "Low"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="next-appt-actions">
                                        <button 
                                            className="btn btn-secondary"
                                            onClick={() => {
                                                setRescheduleAppt(nextAppointment);
                                                setRescheduleDate(nextAppointment.date);
                                                setShowRescheduleModal(true);
                                                fetchDoctorSlots(nextAppointment.doctor?._id, nextAppointment.date);
                                            }}
                                        >
                                            <RotateCcw size={15} /> Reschedule
                                        </button>
                                        <button 
                                            className="btn btn-primary"
                                            onClick={() => setActiveTab("appointments")}
                                        >
                                            View Details <ChevronRight size={15} />
                                        </button>
                                    </div>
                                </section>
                            ) : (
                                <section className="next-appointment-banner" style={{ background: "#ffffff", borderColor: "var(--border-light)" }}>
                                    <div className="next-appt-left">
                                        <div className="next-appt-icon-box" style={{ background: "var(--slate-100)", color: "var(--slate-600)" }}>
                                            <Calendar size={28} />
                                        </div>
                                        <div className="next-appt-info">
                                            <span className="next-appt-tag" style={{ color: "var(--slate-500)" }}>No Upcoming Appointments</span>
                                            <h3 className="next-appt-doc-name">Schedule your next health consultation</h3>
                                            <p style={{ fontSize: "0.85rem", color: "var(--slate-500)", margin: 0 }}>
                                                Browse certified doctors and book an open time slot in seconds.
                                            </p>
                                        </div>
                                    </div>
                                    <button className="btn btn-primary" onClick={() => setActiveTab("find_doctors")}>
                                        <Plus size={16} /> Book Appointment
                                    </button>
                                </section>
                            )}

                            {/* 4 Statistics Metric Cards */}
                            <section className="stats-grid-4">
                                <div className="stat-card" onClick={() => setActiveTab("appointments")} style={{ cursor: "pointer" }}>
                                    <div className="stat-icon-wrapper stat-icon-blue">
                                        <Calendar size={22} />
                                    </div>
                                    <div className="stat-content">
                                        <span className="stat-number">{upcomingCount}</span>
                                        <span className="stat-label-text">Upcoming Appointments</span>
                                    </div>
                                </div>

                                <div className="stat-card" onClick={() => setActiveTab("visit_records")} style={{ cursor: "pointer" }}>
                                    <div className="stat-icon-wrapper stat-icon-emerald">
                                        <CheckCircle2 size={22} />
                                    </div>
                                    <div className="stat-content">
                                        <span className="stat-number">{completedCount}</span>
                                        <span className="stat-label-text">Completed Consultations</span>
                                    </div>
                                </div>

                                <div className="stat-card" onClick={() => setActiveTab("prescriptions")} style={{ cursor: "pointer" }}>
                                    <div className="stat-icon-wrapper stat-icon-amber">
                                        <Pill size={22} />
                                    </div>
                                    <div className="stat-content">
                                        <span className="stat-number">{reminders.length}</span>
                                        <span className="stat-label-text">Active Prescriptions</span>
                                    </div>
                                </div>

                                <div className="stat-card" onClick={() => setActiveTab("notifications")} style={{ cursor: "pointer" }}>
                                    <div className="stat-icon-wrapper stat-icon-purple">
                                        <Bell size={22} />
                                    </div>
                                    <div className="stat-content">
                                        <span className="stat-number">{unreadNotifCount}</span>
                                        <span className="stat-label-text">Unread Reminders</span>
                                    </div>
                                </div>
                            </section>

                            {/* Quick Actions Row */}
                            <section className="quick-actions-section">
                                <div className="section-header-row">
                                    <h3 className="section-title">Quick Actions</h3>
                                </div>
                                <div className="quick-actions-bar">
                                    <button 
                                        className="quick-action-btn primary-action"
                                        onClick={() => setActiveTab("find_doctors")}
                                    >
                                        <Plus size={16} /> Book Appointment
                                    </button>
                                    <button 
                                        className="quick-action-btn"
                                        onClick={() => setActiveTab("find_doctors")}
                                    >
                                        <Stethoscope size={16} /> Find a Doctor
                                    </button>
                                    <button 
                                        className="quick-action-btn"
                                        onClick={() => setActiveTab("appointments")}
                                    >
                                        <Calendar size={16} /> My Appointments
                                    </button>
                                    <button 
                                        className="quick-action-btn"
                                        onClick={() => setActiveTab("visit_records")}
                                    >
                                        <FileText size={16} /> View Visit Records
                                    </button>
                                    <button 
                                        className="quick-action-btn"
                                        onClick={() => setActiveTab("prescriptions")}
                                    >
                                        <Pill size={16} /> View Medicines
                                    </button>
                                </div>
                            </section>

                            {/* Available Doctors Preview on Dashboard */}
                            <section>
                                <div className="section-header-row">
                                    <h3 className="section-title">Available Doctors</h3>
                                    <button className="btn-ghost" onClick={() => setActiveTab("find_doctors")}>
                                        View All ({doctors.length}) <ChevronRight size={14} />
                                    </button>
                                </div>

                                <div className="doctors-grid">
                                    {doctors.slice(0, 3).map((doc) => (
                                        <div key={doc._id} className="doctor-card">
                                            <div className="doctor-card-top">
                                                <div className="doctor-card-avatar">
                                                    {doc.name.charAt(3) || "D"}
                                                </div>
                                                <div className="doctor-card-meta">
                                                    <h4 className="doctor-card-name">{doc.name}</h4>
                                                    <span className="doctor-specialty-tag">{doc.specialisation}</span>
                                                    <span className="doctor-qual-text">{doc.qualification}</span>
                                                </div>
                                            </div>

                                            <div className="doctor-details-list">
                                                <div className="doctor-detail-row">
                                                    <span>Experience</span>
                                                    <strong>{doc.experience} Years</strong>
                                                </div>
                                                <div className="doctor-detail-row">
                                                    <span>Consultation Hours</span>
                                                    <strong>⏰ {doc.workingHours?.start} - {doc.workingHours?.end}</strong>
                                                </div>
                                            </div>

                                            <div className="doctor-card-actions">
                                                <button 
                                                    className="btn btn-primary" 
                                                    style={{ width: "100%" }}
                                                    onClick={() => startBooking(doc)}
                                                >
                                                    <Calendar size={15} /> Book Appointment
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 2: FIND A DOCTOR
                        ========================================================== */}
                    {activeTab === "find_doctors" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.25rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Find the Right Doctor</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Search our network of verified medical specialists and reserve an appointment slot.
                                    </p>
                                </div>
                            </div>

                            {/* Search & Filter Controls */}
                            <div className="search-filter-container">
                                <div className="search-input-box">
                                    <Search size={18} className="search-input-icon" />
                                    <input
                                        type="text"
                                        className="search-text-input"
                                        placeholder="Search by doctor name or specialization..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                </div>

                                <select
                                    className="filter-select"
                                    value={selectedSpecialty}
                                    onChange={(e) => setSelectedSpecialty(e.target.value)}
                                >
                                    <option value="all">All Specializations ({doctors.length})</option>
                                    {specialtiesList.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>

                                {searchQuery && (
                                    <button className="btn btn-secondary" onClick={() => setSearchQuery("")}>
                                        Clear Search
                                    </button>
                                )}
                            </div>

                            {/* Doctor Cards Grid */}
                            <div className="doctors-grid">
                                {filteredDoctors.map((doc) => (
                                    <div key={doc._id} className="doctor-card">
                                        <div className="doctor-card-top">
                                            <div className="doctor-card-avatar">
                                                {doc.name.charAt(3) || "D"}
                                            </div>
                                            <div className="doctor-card-meta">
                                                <h4 className="doctor-card-name">{doc.name}</h4>
                                                <span className="doctor-specialty-tag">{doc.specialisation}</span>
                                                <span className="doctor-qual-text">{doc.qualification}</span>
                                            </div>
                                        </div>

                                        <p style={{ fontSize: "0.82rem", color: "var(--slate-600)", margin: 0, lineHeight: 1.4 }}>
                                            {doc.bio || "Specialized in delivering evidence-based clinical consultations and comprehensive care."}
                                        </p>

                                        <div className="doctor-details-list">
                                            <div className="doctor-detail-row">
                                                <span>Experience</span>
                                                <strong>{doc.experience} Years</strong>
                                            </div>
                                            <div className="doctor-detail-row">
                                                <span>Working Schedule</span>
                                                <strong>⏰ {doc.workingHours?.start} - {doc.workingHours?.end}</strong>
                                            </div>
                                            <div className="doctor-detail-row">
                                                <span>Slot Duration</span>
                                                <strong>{doc.slotDuration || 30} mins</strong>
                                            </div>
                                        </div>

                                        <div className="doctor-card-actions">
                                            <button
                                                className="btn btn-primary"
                                                style={{ width: "100%" }}
                                                onClick={() => startBooking(doc)}
                                            >
                                                <Calendar size={15} /> Book Appointment
                                            </button>
                                        </div>
                                    </div>
                                ))}

                                {filteredDoctors.length === 0 && (
                                    <div className="card" style={{ gridColumn: "1 / -1", padding: "3rem", textAlign: "center" }}>
                                        <Stethoscope size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3 style={{ marginBottom: "0.25rem" }}>No Doctors Found</h3>
                                        <p style={{ color: "var(--slate-500)" }}>Try modifying your search keywords or specialty filter.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 3: MY APPOINTMENTS
                        ========================================================== */}
                    {activeTab === "appointments" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>My Appointments</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Manage your upcoming visits, pre-visit AI analyses, and consultation history.
                                    </p>
                                </div>
                                <button className="btn btn-primary" onClick={() => setActiveTab("find_doctors")}>
                                    <Plus size={16} /> Book New Appointment
                                </button>
                            </div>

                            <div className="appointments-feed">
                                {appointments.map((appt) => (
                                    <div key={appt._id} className="appointment-card">
                                        <div className="appt-card-top-row">
                                            <div className="appt-doc-profile-box">
                                                <div className="appt-doc-avatar">
                                                    {appt.doctor?.name?.charAt(3) || "D"}
                                                </div>
                                                <div className="appt-doc-info-block">
                                                    <h3 className="appt-doc-title">{appt.doctor?.name}</h3>
                                                    <span className="appt-doc-spec-sub">{appt.doctor?.specialisation} • {appt.doctor?.qualification}</span>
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
                                                <span className="appt-cell-label">Time</span>
                                                <span className="appt-cell-value">⏰ {appt.time} - {appt.endTime || "30m"}</span>
                                            </div>
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Chief Complaint</span>
                                                <span className="appt-cell-value">{appt.chiefComplaint || appt.symptoms?.mainSymptoms || "General"}</span>
                                            </div>
                                            <div className="appt-grid-cell">
                                                <span className="appt-cell-label">Severity</span>
                                                <span className="appt-cell-value">{appt.symptoms?.severity || "Moderate"} ({appt.symptoms?.duration || "N/A"})</span>
                                            </div>
                                        </div>

                                        {/* AI Pre-Visit Triage Card */}
                                        {appt.suggestedQuestions && appt.suggestedQuestions.length > 0 && (
                                            <div className="ai-intake-card">
                                                <div className="ai-intake-header">
                                                    <Sparkles size={16} />
                                                    <span>AI Pre-Visit Intake Analysis</span>
                                                    <span className="ai-intake-disclaimer">— For Doctor Review</span>
                                                </div>
                                                <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", margin: 0 }}>
                                                    <strong>Reported Symptoms:</strong> {appt.symptoms?.mainSymptoms}
                                                </p>
                                                <div style={{ marginTop: "0.25rem" }}>
                                                    <strong style={{ fontSize: "0.78rem", color: "var(--primary-800)" }}>Recommended Doctor Questions:</strong>
                                                    <ol className="ai-questions-list">
                                                        {appt.suggestedQuestions.map((q, idx) => (
                                                            <li key={idx}>{q}</li>
                                                        ))}
                                                    </ol>
                                                </div>
                                            </div>
                                        )}

                                        {/* Action Buttons */}
                                        <div className="appt-card-bottom-actions">
                                            {appt.status === "booked" ? (
                                                <>
                                                    <button
                                                        className="btn btn-secondary"
                                                        onClick={() => {
                                                            setRescheduleAppt(appt);
                                                            setRescheduleDate(appt.date);
                                                            setShowRescheduleModal(true);
                                                            fetchDoctorSlots(appt.doctor?._id, appt.date);
                                                        }}
                                                    >
                                                        <RotateCcw size={15} /> Reschedule
                                                    </button>
                                                    <button
                                                        className="btn btn-danger"
                                                        onClick={() => {
                                                            setCancelApptId(appt._id);
                                                            setShowCancelDialog(true);
                                                        }}
                                                    >
                                                        <X size={15} /> Cancel
                                                    </button>
                                                </>
                                            ) : appt.status === "completed" ? (
                                                <button
                                                    className="btn btn-outline-primary"
                                                    onClick={() => setActiveTab("visit_records")}
                                                >
                                                    <FileText size={15} /> View Visit Summary & Prescription
                                                </button>
                                            ) : (
                                                <span style={{ fontSize: "0.85rem", color: "var(--rose-600)", fontWeight: "500" }}>
                                                    Cancelled ({appt.cancelReason || "Cancelled by user"})
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}

                                {appointments.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <Calendar size={42} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Appointments Scheduled</h3>
                                        <p style={{ color: "var(--slate-500)", marginBottom: "1.5rem" }}>
                                            You do not have any active or past appointments yet.
                                        </p>
                                        <button className="btn btn-primary" onClick={() => setActiveTab("find_doctors")}>
                                            <Plus size={16} /> Find a Doctor & Book
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 4: VISIT RECORDS & AI SUMMARIES
                        ========================================================== */}
                    {activeTab === "visit_records" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Medical Visit Records</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Clinical notes, doctor diagnoses, and patient-friendly AI summaries.
                                    </p>
                                </div>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                                {visits.map((v) => (
                                    <div key={v._id} className="record-card">
                                        <div className="appt-card-top-row">
                                            <div>
                                                <h3 style={{ fontSize: "1.1rem", color: "var(--slate-900)" }}>
                                                    Consultation with {v.doctor?.name} ({v.doctor?.specialisation})
                                                </h3>
                                                <span style={{ fontSize: "0.82rem", color: "var(--slate-500)" }}>
                                                    📅 Date: {v.appointment?.date} at {v.appointment?.time}
                                                </span>
                                            </div>

                                            <span className="badge badge-emerald" style={{ fontSize: "0.85rem", padding: "0.35rem 0.85rem" }}>
                                                Diagnosis: {v.diagnosis}
                                            </span>
                                        </div>

                                        {/* Doctor Clinical Notes */}
                                        {v.clinicalNotes && (
                                            <div style={{ background: "var(--slate-50)", padding: "1rem 1.25rem", borderRadius: "var(--radius-md)", border: "1px solid var(--border-light)" }}>
                                                <strong style={{ fontSize: "0.78rem", textTransform: "uppercase", color: "var(--slate-500)", display: "block", marginBottom: "0.25rem" }}>
                                                    Doctor's Clinical Notes
                                                </strong>
                                                <p style={{ fontSize: "0.875rem", color: "var(--slate-800)", margin: 0 }}>
                                                    {v.clinicalNotes}
                                                </p>
                                            </div>
                                        )}

                                        {/* Patient-Friendly AI Summary Card */}
                                        {v.aiSummary && v.aiSummary.visitSummary && (
                                            <div className="ai-intake-card" style={{ background: "var(--emerald-50)", borderColor: "#a7f3d0" }}>
                                                <div className="ai-intake-header" style={{ color: "var(--emerald-700)" }}>
                                                    <Sparkles size={16} />
                                                    <span>Patient-Friendly AI Consultation Summary</span>
                                                </div>
                                                <p style={{ fontSize: "0.875rem", color: "var(--slate-800)", margin: "0.25rem 0" }}>
                                                    {v.aiSummary.visitSummary}
                                                </p>
                                                {v.aiSummary.medicationSchedule && (
                                                    <div style={{ marginTop: "0.5rem" }}>
                                                        <strong style={{ fontSize: "0.8rem", color: "var(--emerald-700)" }}>Medication Schedule:</strong>
                                                        <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", margin: "0.15rem 0" }}>{v.aiSummary.medicationSchedule}</p>
                                                    </div>
                                                )}
                                                {v.aiSummary.followUpSteps && (
                                                    <div style={{ marginTop: "0.5rem" }}>
                                                        <strong style={{ fontSize: "0.8rem", color: "var(--emerald-700)" }}>Follow-up Care:</strong>
                                                        <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", margin: "0.15rem 0" }}>{v.aiSummary.followUpSteps}</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Prescriptions Table */}
                                        {v.prescriptions && v.prescriptions.length > 0 && (
                                            <div>
                                                <h4 style={{ fontSize: "0.95rem", marginBottom: "0.75rem", color: "var(--slate-800)" }}>Prescribed Medications</h4>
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

                                {visits.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <FileText size={42} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Visit Records Available</h3>
                                        <p style={{ color: "var(--slate-500)" }}>Completed consultations with clinical summaries will appear here.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 5: PRESCRIPTIONS
                        ========================================================== */}
                    {activeTab === "prescriptions" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>My Prescriptions</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Active and prescribed medications from your medical consultations.
                                    </p>
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "1.25rem" }}>
                                {visits.flatMap(v => (v.prescriptions || []).map(p => ({ ...p, doctor: v.doctor, date: v.appointment?.date }))).map((med, idx) => (
                                    <div key={idx} className="card" style={{ padding: "1.35rem" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                                <div className="stat-icon-wrapper stat-icon-amber" style={{ width: "38px", height: "38px" }}>
                                                    <Pill size={18} />
                                                </div>
                                                <div>
                                                    <h4 style={{ fontSize: "1.05rem", color: "var(--slate-900)" }}>{med.medicineName}</h4>
                                                    <span style={{ fontSize: "0.78rem", color: "var(--slate-500)" }}>Dosage: {med.dosage}</span>
                                                </div>
                                            </div>
                                            <span className="badge badge-blue">Active</span>
                                        </div>

                                        <div className="doctor-details-list" style={{ marginBottom: "0.75rem" }}>
                                            <div className="doctor-detail-row">
                                                <span>Frequency</span>
                                                <strong>{med.frequency}</strong>
                                            </div>
                                            <div className="doctor-detail-row">
                                                <span>Duration</span>
                                                <strong>{med.duration}</strong>
                                            </div>
                                            <div className="doctor-detail-row">
                                                <span>Prescribed By</span>
                                                <strong>{med.doctor?.name || "Doctor"}</strong>
                                            </div>
                                        </div>

                                        {med.instructions && (
                                            <div style={{ fontSize: "0.8rem", color: "var(--slate-600)", background: "var(--slate-50)", padding: "0.5rem 0.75rem", borderRadius: "var(--radius-sm)" }}>
                                                <strong>Instructions:</strong> {med.instructions}
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {visits.every(v => !v.prescriptions || v.prescriptions.length === 0) && (
                                    <div className="card" style={{ gridColumn: "1 / -1", padding: "3rem", textAlign: "center" }}>
                                        <Pill size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Active Prescriptions</h3>
                                        <p style={{ color: "var(--slate-500)" }}>You do not have any prescribed medications on record.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 6: MEDICATION REMINDERS
                        ========================================================== */}
                    {activeTab === "reminders" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Medication Reminders</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Automated daily dosage schedule to help you stay on track with your treatment.
                                    </p>
                                </div>
                            </div>

                            <div className="reminders-schedule-feed">
                                {reminders.map((r) => (
                                    <div key={r._id} className="reminder-card-item">
                                        <div className="reminder-item-left">
                                            <div className="reminder-icon-circle">
                                                <Clock size={22} />
                                            </div>
                                            <div>
                                                <h4 style={{ fontSize: "1.05rem", color: "var(--slate-900)" }}>{r.medicineName}</h4>
                                                <span style={{ fontSize: "0.82rem", color: "var(--slate-500)" }}>
                                                    Dosage: {r.dosage} • Frequency: {r.frequency}
                                                </span>
                                                <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.35rem" }}>
                                                    {(r.times || ["08:00 AM", "08:00 PM"]).map((t, idx) => (
                                                        <span key={idx} className="badge badge-slate" style={{ fontSize: "0.72rem" }}>
                                                            ⏰ {t}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ textAlign: "right" }}>
                                            <span className="badge badge-emerald">Daily Schedule Active</span>
                                            <p style={{ fontSize: "0.75rem", color: "var(--slate-400)", marginTop: "0.25rem", margin: 0 }}>
                                                Duration: {r.startDate} to {r.endDate}
                                            </p>
                                        </div>
                                    </div>
                                ))}

                                {reminders.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <Clock size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Medication Reminders Scheduled</h3>
                                        <p style={{ color: "var(--slate-500)" }}>Reminders are automatically generated when doctors prescribe medications.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 7: NOTIFICATIONS CENTER
                        ========================================================== */}
                    {activeTab === "notifications" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Notifications Center</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Appointment updates, reminder dispatches, and doctor schedule announcements.
                                    </p>
                                </div>
                                <button className="btn btn-secondary" onClick={() => api.put("/notifications/mark-all-read").then(loadPatientData)}>
                                    <Check size={16} /> Mark All as Read
                                </button>
                            </div>

                            <div className="notification-feed">
                                {notifications.map((n) => (
                                    <div key={n._id} className={`notif-full-item ${!n.isRead ? "unread" : ""}`}>
                                        <div className="stat-icon-wrapper stat-icon-blue" style={{ width: "40px", height: "40px" }}>
                                            <Bell size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.2rem" }}>
                                                <strong style={{ fontSize: "0.95rem", color: "var(--slate-900)" }}>{n.subject}</strong>
                                                <span style={{ fontSize: "0.75rem", color: "var(--slate-400)" }}>
                                                    {new Date(n.createdAt).toLocaleDateString()} {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                            <p style={{ fontSize: "0.85rem", color: "var(--slate-600)", margin: 0 }}>{n.body}</p>
                                        </div>
                                    </div>
                                ))}

                                {notifications.length === 0 && (
                                    <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                                        <Bell size={40} style={{ margin: "0 auto 1rem", color: "var(--slate-400)" }} />
                                        <h3>No Notifications</h3>
                                        <p style={{ color: "var(--slate-500)" }}>You're all caught up with your healthcare alerts.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 8: MY PROFILE
                        ========================================================== */}
                    {activeTab === "profile" && (
                        <div>
                            <div className="section-header-row" style={{ marginBottom: "1.5rem" }}>
                                <div>
                                    <h2 className="section-title" style={{ fontSize: "1.35rem" }}>Patient Profile & Settings</h2>
                                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", margin: 0 }}>
                                        Manage your account contact information, calendar sync, and preferences.
                                    </p>
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                                {/* Personal Info Card */}
                                <div className="card" style={{ padding: "1.75rem" }}>
                                    <h3 style={{ fontSize: "1.1rem", marginBottom: "1.25rem" }}>Personal Information</h3>

                                    {profileMsg && (
                                        <div style={{ padding: "0.75rem 1rem", background: "var(--emerald-50)", border: "1px solid var(--emerald-100)", color: "var(--emerald-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                            {profileMsg}
                                        </div>
                                    )}

                                    <form onSubmit={handleSaveProfile}>
                                        <div className="form-group">
                                            <label>Full Name</label>
                                            <input type="text" className="form-input" value={user?.name || ""} disabled />
                                        </div>

                                        <div className="form-group">
                                            <label>Email Address</label>
                                            <input type="email" className="form-input" value={user?.email || ""} disabled />
                                        </div>

                                        <div className="form-group">
                                            <label>Phone Number</label>
                                            <input 
                                                type="tel" 
                                                className="form-input" 
                                                value={profilePhone} 
                                                onChange={(e) => setProfilePhone(e.target.value)} 
                                                placeholder="+1 (555) 000-0000"
                                            />
                                        </div>

                                        <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                                            {profileSaving ? "Saving..." : "Update Contact Info"}
                                        </button>
                                    </form>
                                </div>

                                {/* Calendar & Preferences Card */}
                                <div className="card" style={{ padding: "1.75rem" }}>
                                    <h3 style={{ fontSize: "1.1rem", marginBottom: "1.25rem" }}>Google Calendar Sync</h3>
                                    <p style={{ fontSize: "0.85rem", color: "var(--slate-600)", marginBottom: "1rem" }}>
                                        Connect your Google Calendar to automatically synchronize booked healthcare consultations, updates, and cancellations in real-time.
                                    </p>

                                    <div style={{ padding: "1rem", background: "var(--slate-50)", borderRadius: "var(--radius-md)", border: "1px solid var(--border-light)", marginBottom: "1.25rem" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                            <Calendar size={22} className="text-primary-600" />
                                            <div>
                                                <strong style={{ fontSize: "0.875rem", color: "var(--slate-900)" }}>Calendar Integration</strong>
                                                <p style={{ fontSize: "0.78rem", color: "var(--slate-500)", margin: 0 }}>Syncs with Google Calendar API</p>
                                            </div>
                                        </div>
                                    </div>

                                    <button className="btn btn-secondary" onClick={() => api.post("/calendar/connect-mock").then(loadPatientData)}>
                                        Sync Google Calendar
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* ==========================================================
                MULTI-STEP APPOINTMENT BOOKING WIZARD MODAL
                ========================================================== */}
            {showBookingModal && selectedDoctor && (
                <div className="modal-backdrop">
                    <div className="modal-dialog-card">
                        {/* Header */}
                        <div className="modal-header">
                            <div className="modal-title-box">
                                <h3 className="modal-title">Book Consultation</h3>
                                <span className="modal-subtitle">with {selectedDoctor.name} ({selectedDoctor.specialisation})</span>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowBookingModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        {/* Stepper Progress */}
                        <div className="booking-stepper">
                            <div className={`step-indicator ${bookingStep >= 1 ? "active" : ""} ${bookingStep > 1 ? "completed" : ""}`}>
                                <span className="step-number-circle">1</span>
                                <span>Date & Time</span>
                            </div>
                            <div style={{ flex: 1, height: "2px", background: bookingStep > 1 ? "var(--emerald-500)" : "var(--slate-200)", margin: "0 0.5rem" }} />
                            <div className={`step-indicator ${bookingStep >= 2 ? "active" : ""} ${bookingStep > 2 ? "completed" : ""}`}>
                                <span className="step-number-circle">2</span>
                                <span>Symptoms</span>
                            </div>
                            <div style={{ flex: 1, height: "2px", background: bookingStep > 2 ? "var(--emerald-500)" : "var(--slate-200)", margin: "0 0.5rem" }} />
                            <div className={`step-indicator ${bookingStep === 3 ? "active" : ""}`}>
                                <span className="step-number-circle">3</span>
                                <span>Confirmation</span>
                            </div>
                        </div>

                        {/* Body */}
                        <div className="modal-body-scroll">
                            {bookingError && (
                                <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1.25rem" }}>
                                    {bookingError}
                                </div>
                            )}

                            {/* STEP 1: DATE & SLOT SELECTION */}
                            {bookingStep === 1 && (
                                <div>
                                    <div className="form-group">
                                        <label>Select Consultation Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={selectedDate}
                                            min={new Date().toISOString().split("T")[0]}
                                            onChange={(e) => {
                                                setSelectedDate(e.target.value);
                                                setSelectedSlot(null);
                                                fetchDoctorSlots(selectedDoctor._id, e.target.value);
                                            }}
                                        />
                                    </div>

                                    {/* 5-Minute Slot Hold Active Badge */}
                                    {activeHoldId && (
                                        <div className="slot-hold-countdown-card">
                                            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                                                <Clock size={20} className="text-amber-600" />
                                                <div>
                                                    <strong style={{ fontSize: "0.85rem", color: "var(--amber-800)" }}>
                                                        Slot Temporarily Held: {selectedSlot?.time}
                                                    </strong>
                                                    <p style={{ fontSize: "0.75rem", color: "var(--amber-700)", margin: 0 }}>
                                                        Reserved for 5 minutes while you complete symptom intake.
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="countdown-digits">{formatTime(holdRemainingSecs)}</span>
                                        </div>
                                    )}

                                    <div>
                                        <label style={{ fontSize: "0.8125rem", fontWeight: "600", color: "var(--slate-700)" }}>
                                            Available Time Slots ({availableSlots.filter(s => s.available).length} open)
                                        </label>

                                        {loadingSlots ? (
                                            <p style={{ fontSize: "0.85rem", color: "var(--slate-500)", padding: "1.5rem 0", textAlign: "center" }}>
                                                Computing open slots for {selectedDate}...
                                            </p>
                                        ) : (
                                            <div className="slots-grid-picker">
                                                {availableSlots.map((slot) => {
                                                    const isSelected = selectedSlot?.time === slot.time;
                                                    return (
                                                        <button
                                                            key={slot.time}
                                                            type="button"
                                                            className={`slot-pick-btn ${isSelected ? "selected" : ""}`}
                                                            disabled={!slot.available && !isSelected}
                                                            onClick={() => handleSelectSlot(slot)}
                                                        >
                                                            {slot.time}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {availableSlots.length === 0 && !loadingSlots && (
                                            <p style={{ fontSize: "0.85rem", color: "var(--slate-500)", padding: "1rem 0" }}>
                                                No consulting slots open on this date (doctor may be off or fully booked). Please choose another date.
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* STEP 2: SYMPTOM INTAKE FORM */}
                            {bookingStep === 2 && (
                                <div>
                                    <div className="form-group">
                                        <label>What symptoms are you experiencing? *</label>
                                        <textarea
                                            className="form-textarea"
                                            placeholder="Describe your symptoms in detail (e.g. Chest discomfort after walking, shortness of breath, mild dizziness)..."
                                            value={symptoms.mainSymptoms}
                                            onChange={(e) => setSymptoms({ ...symptoms, mainSymptoms: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label>How long have you experienced these symptoms?</label>
                                        <select
                                            className="form-select"
                                            value={symptoms.duration}
                                            onChange={(e) => setSymptoms({ ...symptoms, duration: e.target.value })}
                                        >
                                            <option value="Less than 24 hours">Less than 24 hours</option>
                                            <option value="1-3 days">1 to 3 days</option>
                                            <option value="4-7 days">4 to 7 days</option>
                                            <option value="1-2 weeks">1 to 2 weeks</option>
                                            <option value="More than a month">More than a month</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label>Symptom Severity Level</label>
                                        <div className="severity-pill-group">
                                            {["Mild", "Moderate", "Severe"].map((sev) => (
                                                <div
                                                    key={sev}
                                                    className={`severity-pill-option ${symptoms.severity === sev ? `selected severity-${sev.toLowerCase()}` : ""}`}
                                                    onClick={() => setSymptoms({ ...symptoms, severity: sev })}
                                                >
                                                    {sev}
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="form-group">
                                        <label>Additional Information or Medical History (Optional)</label>
                                        <textarea
                                            className="form-textarea"
                                            placeholder="Any existing conditions, medications currently taking, allergies, or prior history..."
                                            value={symptoms.additionalInfo}
                                            onChange={(e) => setSymptoms({ ...symptoms, additionalInfo: e.target.value })}
                                            rows={2}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* STEP 3: REVIEW & CONFIRM */}
                            {bookingStep === 3 && (
                                <div>
                                    <h4 style={{ fontSize: "1rem", marginBottom: "1rem", color: "var(--slate-900)" }}>
                                        Review Appointment Details
                                    </h4>

                                    <div className="doctor-details-list" style={{ padding: "1rem", marginBottom: "1.25rem" }}>
                                        <div className="doctor-detail-row">
                                            <span>Doctor</span>
                                            <strong>{selectedDoctor.name}</strong>
                                        </div>
                                        <div className="doctor-detail-row">
                                            <span>Specialization</span>
                                            <strong>{selectedDoctor.specialisation}</strong>
                                        </div>
                                        <div className="doctor-detail-row">
                                            <span>Consultation Date</span>
                                            <strong>📅 {selectedDate}</strong>
                                        </div>
                                        <div className="doctor-detail-row">
                                            <span>Reserved Time Slot</span>
                                            <strong>⏰ {selectedSlot?.time}</strong>
                                        </div>
                                        <div className="doctor-detail-row">
                                            <span>Reported Symptoms</span>
                                            <strong>{symptoms.mainSymptoms}</strong>
                                        </div>
                                        <div className="doctor-detail-row">
                                            <span>Severity & Duration</span>
                                            <strong>{symptoms.severity} ({symptoms.duration})</strong>
                                        </div>
                                    </div>

                                    <div className="ai-intake-card">
                                        <div className="ai-intake-header">
                                            <Sparkles size={16} />
                                            <span>AI Pre-Consultation Triage</span>
                                        </div>
                                        <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", margin: 0 }}>
                                            Upon confirmation, our AI clinical assistant will analyze your symptoms to calculate triage urgency and generate clinical questions for your doctor's review.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer Actions */}
                        <div className="modal-footer">
                            {bookingStep === 1 && (
                                <>
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowBookingModal(false)}>
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        disabled={!selectedSlot}
                                        onClick={() => setBookingStep(2)}
                                    >
                                        Proceed to Symptoms <ChevronRight size={15} />
                                    </button>
                                </>
                            )}

                            {bookingStep === 2 && (
                                <>
                                    <button type="button" className="btn btn-secondary" onClick={() => setBookingStep(1)}>
                                        Back
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        disabled={!symptoms.mainSymptoms.trim()}
                                        onClick={() => setBookingStep(3)}
                                    >
                                        Review & Confirm <ChevronRight size={15} />
                                    </button>
                                </>
                            )}

                            {bookingStep === 3 && (
                                <>
                                    <button type="button" className="btn btn-secondary" onClick={() => setBookingStep(2)}>
                                        Back
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        disabled={bookingSubmitting}
                                        onClick={handleConfirmBooking}
                                    >
                                        {bookingSubmitting ? "Confirming Booking & Running AI Triage..." : "Confirm Appointment Booking"}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ==========================================================
                RESCHEDULE APPOINTMENT MODAL
                ========================================================== */}
            {showRescheduleModal && rescheduleAppt && (
                <div className="modal-backdrop">
                    <div className="modal-dialog-card" style={{ maxWidth: "560px" }}>
                        <div className="modal-header">
                            <div className="modal-title-box">
                                <h3 className="modal-title">Reschedule Appointment</h3>
                                <span className="modal-subtitle">with {rescheduleAppt.doctor?.name}</span>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowRescheduleModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="modal-body-scroll">
                            <div className="form-group">
                                <label>Choose New Date</label>
                                <input
                                    type="date"
                                    className="form-input"
                                    value={rescheduleDate}
                                    min={new Date().toISOString().split("T")[0]}
                                    onChange={(e) => {
                                        setRescheduleDate(e.target.value);
                                        setRescheduleSlot(null);
                                        fetchDoctorSlots(rescheduleAppt.doctor?._id, e.target.value);
                                    }}
                                />
                            </div>

                            <label style={{ fontSize: "0.8125rem", fontWeight: "600", color: "var(--slate-700)" }}>
                                Select New Time Slot
                            </label>
                            <div className="slots-grid-picker">
                                {availableSlots.map((slot) => (
                                    <button
                                        key={slot.time}
                                        type="button"
                                        className={`slot-pick-btn ${rescheduleSlot?.time === slot.time ? "selected" : ""}`}
                                        disabled={!slot.available}
                                        onClick={() => setRescheduleSlot(slot)}
                                    >
                                        {slot.time}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowRescheduleModal(false)}>Cancel</button>
                            <button className="btn btn-primary" disabled={!rescheduleSlot} onClick={handleReschedule}>
                                Confirm Reschedule
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ==========================================================
                CANCEL APPOINTMENT CONFIRMATION DIALOG
                ========================================================== */}
            {showCancelDialog && (
                <div className="modal-backdrop">
                    <div className="modal-dialog-card" style={{ maxWidth: "480px" }}>
                        <div className="modal-header">
                            <h3 className="modal-title" style={{ color: "var(--rose-700)" }}>Cancel Appointment</h3>
                            <button className="modal-close-btn" onClick={() => setShowCancelDialog(false)}><X size={20} /></button>
                        </div>
                        <div className="modal-body-scroll">
                            <p style={{ fontSize: "0.875rem", color: "var(--slate-600)", marginBottom: "1rem" }}>
                                Are you sure you want to cancel this appointment? Your reserved time slot will be released for other patients and Google Calendar event will be removed.
                            </p>
                            <div className="form-group">
                                <label>Cancellation Reason (Optional)</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    placeholder="e.g. Schedule conflict, feeling better"
                                />
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowCancelDialog(false)}>Keep Appointment</button>
                            <button className="btn btn-danger" onClick={handleConfirmCancel}>Confirm Cancellation</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}