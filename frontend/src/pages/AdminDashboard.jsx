import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { 
    Users, 
    Calendar, 
    Clock, 
    ShieldCheck, 
    Plus, 
    Search, 
    Trash2, 
    Edit, 
    AlertTriangle, 
    CheckCircle2, 
    Bell, 
    X,
    Building2,
    CalendarOff,
    Send
} from "lucide-react";

export default function AdminDashboard() {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [stats, setStats] = useState({});
    const [doctors, setDoctors] = useState([]);
    const [affectedAppointments, setAffectedAppointments] = useState([]);
    const [notificationLogs, setNotificationLogs] = useState([]);
    const [notificationStats, setNotificationStats] = useState({});
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);

    const [activeTab, setActiveTab] = useState("doctors"); // doctors, leave_mgmt, affected_appts, system_queue, profile
    const [mobileOpen, setMobileOpen] = useState(false);
    const [searchDoctor, setSearchDoctor] = useState("");
    const [loading, setLoading] = useState(true);

    // Add Doctor Form Modal State
    const [showAddDoctorModal, setShowAddDoctorModal] = useState(false);
    const [docForm, setDocForm] = useState({
        name: "",
        email: "",
        password: "Password123!",
        specialisation: "",
        qualification: "MBBS, MD",
        experience: 5,
        bio: "Dedicated specialist delivering evidence-based patient care.",
        start: "09:00",
        end: "17:00",
        slotDuration: 30
    });
    const [docFormError, setDocFormError] = useState("");
    const [docFormSuccess, setDocFormSuccess] = useState("");

    // Edit Doctor Modal State
    const [showEditModal, setShowEditModal] = useState(false);
    const [editDoctor, setEditDoctor] = useState(null);

    // Leave Management Form State
    const [leaveDoctorId, setLeaveDoctorId] = useState("");
    const [leaveDate, setLeaveDate] = useState("");
    const [leaveReason, setLeaveReason] = useState("Personal leave");
    const [leaveMessage, setLeaveMessage] = useState("");
    const [leaveError, setLeaveError] = useState("");
    const [leaveSubmitting, setLeaveSubmitting] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem("token");
        const savedUser = localStorage.getItem("user");

        if (!token || !savedUser) {
            navigate("/login");
            return;
        }

        try {
            const parsedUser = JSON.parse(savedUser);
            if (parsedUser.role !== "admin") {
                navigate(`/${parsedUser.role}`);
                return;
            }
            setUser(parsedUser);
        } catch (e) {
            navigate("/login");
            return;
        }

        loadAdminData();
    }, []);

    const loadAdminData = async () => {
        setLoading(true);
        try {
            const [statsRes, docRes, affectedRes, notifRes, inAppRes] = await Promise.all([
                api.get("/users/admin/stats"),
                api.get("/doctors"),
                api.get("/doctors/admin/affected-appointments"),
                api.get("/notifications/all"),
                api.get("/notifications/my")
            ]);

            setStats(statsRes.data.stats || {});
            setDoctors(docRes.data.doctors || []);
            setAffectedAppointments(affectedRes.data.affectedAppointments || []);
            setNotificationLogs(notifRes.data.notifications || []);
            setNotificationStats(notifRes.data.stats || {});
            setNotifications(inAppRes.data.notifications || []);
            setUnreadNotifCount(inAppRes.data.unreadCount || 0);

            if (docRes.data.doctors?.length > 0 && !leaveDoctorId) {
                setLeaveDoctorId(docRes.data.doctors[0]._id);
            }
        } catch (err) {
            console.error("Error loading admin dashboard data:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    };

    // Create New Doctor Profile
    const handleCreateDoctor = async (e) => {
        e.preventDefault();
        setDocFormError("");
        setDocFormSuccess("");

        try {
            await api.post("/doctors", {
                name: docForm.name,
                email: docForm.email,
                password: docForm.password,
                specialisation: docForm.specialisation,
                qualification: docForm.qualification,
                experience: docForm.experience,
                bio: docForm.bio,
                workingHours: {
                    start: docForm.start,
                    end: docForm.end,
                    daysOfWeek: [1, 2, 3, 4, 5]
                },
                slotDuration: Number(docForm.slotDuration)
            });

            setDocFormSuccess(`✓ Doctor ${docForm.name} created successfully!`);
            setTimeout(() => {
                setShowAddDoctorModal(false);
                setDocFormSuccess("");
                setDocForm({
                    name: "",
                    email: "",
                    password: "Password123!",
                    specialisation: "",
                    qualification: "MBBS, MD",
                    experience: 5,
                    bio: "Dedicated specialist delivering evidence-based patient care.",
                    start: "09:00",
                    end: "17:00",
                    slotDuration: 30
                });
                loadAdminData();
            }, 1400);
        } catch (err) {
            setDocFormError(err.response?.data?.message || "Failed to create doctor profile.");
        }
    };

    // Edit Doctor
    const handleUpdateDoctor = async (e) => {
        e.preventDefault();
        try {
            await api.put(`/doctors/${editDoctor._id}`, {
                name: editDoctor.name,
                specialisation: editDoctor.specialisation,
                qualification: editDoctor.qualification,
                experience: editDoctor.experience,
                bio: editDoctor.bio,
                workingHours: editDoctor.workingHours,
                slotDuration: editDoctor.slotDuration,
                isActive: editDoctor.isActive
            });

            alert("✓ Doctor profile updated successfully.");
            setShowEditModal(false);
            loadAdminData();
        } catch (err) {
            alert("Failed to update doctor: " + (err.response?.data?.message || err.message));
        }
    };

    // Add Doctor Leave
    const handleAddLeave = async (e) => {
        e.preventDefault();
        if (!leaveDoctorId || !leaveDate) {
            setLeaveError("Doctor and leave date are required.");
            return;
        }

        setLeaveSubmitting(true);
        setLeaveError("");
        setLeaveMessage("");

        try {
            const res = await api.post(`/doctors/${leaveDoctorId}/leave`, {
                date: leaveDate,
                reason: leaveReason
            });

            setLeaveMessage(`✓ Leave registered for ${leaveDate}. ${res.data.affectedAppointmentsCount} affected appointment(s) cancelled and patients notified.`);
            setLeaveDate("");
            loadAdminData();
        } catch (err) {
            setLeaveError(err.response?.data?.message || "Failed to schedule doctor leave.");
        } finally {
            setLeaveSubmitting(false);
        }
    };

    // Remove Doctor Leave
    const handleRemoveLeave = async (doctorId, date) => {
        if (!confirm(`Are you sure you want to remove leave for ${date}?`)) return;

        try {
            await api.delete(`/doctors/${doctorId}/leave`, {
                data: { date }
            });
            alert(`✓ Leave removed for ${date}.`);
            loadAdminData();
        } catch (err) {
            alert("Failed to remove leave: " + (err.response?.data?.message || err.message));
        }
    };

    // Trigger Notification Retries
    const handleTriggerRetries = async () => {
        try {
            const res = await api.post("/notifications/process-retries");
            alert(res.data.message || "Notification retry process completed.");
            loadAdminData();
        } catch (err) {
            alert("Failed to process retries.");
        }
    };

    const filteredDoctors = doctors.filter(doc => 
        doc.name.toLowerCase().includes(searchDoctor.toLowerCase()) ||
        doc.specialisation.toLowerCase().includes(searchDoctor.toLowerCase()) ||
        doc.email.toLowerCase().includes(searchDoctor.toLowerCase())
    );

    return (
        <div className="app-container">
            {/* Sidebar Navigation */}
            <Sidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                role="admin"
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
                        activeTab === "doctors" ? "Doctor Directory & Profiles" :
                        activeTab === "leave_mgmt" ? "Leave Scheduling" :
                        activeTab === "affected_appts" ? "Affected Bookings Audit" :
                        activeTab === "system_queue" ? "Notification Queue Health" : "Admin Profile"
                    }
                    role="admin"
                    user={user}
                    notifications={notifications}
                    unreadCount={unreadNotifCount}
                    onOpenNotificationsTab={() => setActiveTab("system_queue")}
                    onRefresh={loadAdminData}
                    onToggleMobile={() => setMobileOpen(!mobileOpen)}
                    onLogout={handleLogout}
                />

                <main className="main-content-scroll animate-fade-in">
                    {/* Welcome Banner */}
                    <div className="section-header-row" style={{ marginBottom: "1.75rem" }}>
                        <div>
                            <h1 className="greeting-title">Hospital Administration 🛡️</h1>
                            <p className="greeting-subtitle">
                                Doctor directory, slot duration parameters, leave conflict resolution, and notification health.
                            </p>
                        </div>
                        <button className="btn btn-primary" onClick={() => setShowAddDoctorModal(true)}>
                            <Plus size={16} /> Register New Doctor
                        </button>
                    </div>

                    {/* Stat Cards */}
                    <section className="stats-grid-4">
                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-blue">
                                <Users size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{stats.totalDoctors || doctors.length}</span>
                                <span className="stat-label-text">Active Doctors</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-emerald">
                                <Users size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{stats.totalPatients || 0}</span>
                                <span className="stat-label-text">Registered Patients</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-amber">
                                <Calendar size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{stats.totalAppointments || 0}</span>
                                <span className="stat-label-text">Total Consultations</span>
                            </div>
                        </div>

                        <div className="stat-card">
                            <div className="stat-icon-wrapper stat-icon-purple">
                                <AlertTriangle size={22} />
                            </div>
                            <div className="stat-content">
                                <span className="stat-number">{affectedAppointments.length}</span>
                                <span className="stat-label-text">Leave Conflicts Audited</span>
                            </div>
                        </div>
                    </section>

                    {/* ==========================================================
                        TAB 1: DOCTOR DIRECTORY
                        ========================================================== */}
                    {activeTab === "doctors" && (
                        <div>
                            <div className="search-filter-container">
                                <div className="search-input-box">
                                    <Search size={18} className="search-input-icon" />
                                    <input
                                        type="text"
                                        className="search-text-input"
                                        placeholder="Search doctor by name, email, or specialization..."
                                        value={searchDoctor}
                                        onChange={(e) => setSearchDoctor(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="card" style={{ padding: "0", overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.875rem" }}>
                                    <thead>
                                        <tr style={{ background: "var(--slate-50)", borderBottom: "1px solid var(--border-light)", color: "var(--slate-600)", fontWeight: "600" }}>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Doctor Name</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Email</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Specialization</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Consulting Hours</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Slot Duration</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredDoctors.map((doc) => (
                                            <tr key={doc._id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                                                <td style={{ padding: "0.85rem 1.25rem", fontWeight: "600", color: "var(--slate-900)" }}>
                                                    {doc.name}
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-600)" }}>{doc.email}</td>
                                                <td style={{ padding: "0.85rem 1.25rem" }}>
                                                    <span className="doctor-specialty-tag">{doc.specialisation}</span>
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-700)" }}>
                                                    ⏰ {doc.workingHours?.start} - {doc.workingHours?.end}
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-700)" }}>
                                                    {doc.slotDuration} mins
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem" }}>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => {
                                                            setEditDoctor({ ...doc });
                                                            setShowEditModal(true);
                                                        }}
                                                    >
                                                        <Edit size={13} /> Edit
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 2: LEAVE SCHEDULING
                        ========================================================== */}
                    {activeTab === "leave_mgmt" && (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: "1.75rem" }}>
                            {/* Leave Add Form */}
                            <div className="card" style={{ padding: "1.75rem" }}>
                                <h3 style={{ marginBottom: "0.35rem" }}>Schedule Doctor Leave</h3>
                                <p style={{ fontSize: "0.82rem", color: "var(--slate-500)", marginBottom: "1.25rem" }}>
                                    Adding a leave automatically prevents new bookings, cancels affected appointments, updates Google Calendar, and dispatches notification emails to patients.
                                </p>

                                {leaveError && (
                                    <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                        {leaveError}
                                    </div>
                                )}

                                {leaveMessage && (
                                    <div style={{ padding: "0.75rem 1rem", background: "var(--emerald-50)", border: "1px solid var(--emerald-100)", color: "var(--emerald-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                        {leaveMessage}
                                    </div>
                                )}

                                <form onSubmit={handleAddLeave}>
                                    <div className="form-group">
                                        <label>Select Doctor *</label>
                                        <select
                                            className="form-select"
                                            value={leaveDoctorId}
                                            onChange={(e) => setLeaveDoctorId(e.target.value)}
                                            required
                                        >
                                            {doctors.map(d => (
                                                <option key={d._id} value={d._id}>
                                                    {d.name} ({d.specialisation})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label>Leave Date *</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={leaveDate}
                                            min={new Date().toISOString().split("T")[0]}
                                            onChange={(e) => setLeaveDate(e.target.value)}
                                            required
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label>Reason</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={leaveReason}
                                            onChange={(e) => setLeaveReason(e.target.value)}
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        className="btn btn-danger"
                                        style={{ width: "100%", padding: "0.75rem" }}
                                        disabled={leaveSubmitting}
                                    >
                                        <CalendarOff size={16} />
                                        {leaveSubmitting ? "Processing Leave..." : "Schedule Leave & Notify Patients"}
                                    </button>
                                </form>
                            </div>

                            {/* Active Doctor Leaves */}
                            <div className="card" style={{ padding: "1.75rem" }}>
                                <h3 style={{ marginBottom: "1rem" }}>Active Doctor Leaves</h3>
                                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                                    {doctors.map(doc => (
                                        doc.leaveDays && doc.leaveDays.length > 0 ? (
                                            <div key={doc._id} style={{ background: "var(--slate-50)", padding: "1rem", borderRadius: "var(--radius-md)", border: "1px solid var(--border-light)" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                                                    <strong>{doc.name} ({doc.specialisation})</strong>
                                                    <span className="badge badge-amber">{doc.leaveDays.length} day(s)</span>
                                                </div>
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                                                    {doc.leaveDays.map(dateStr => (
                                                        <span key={dateStr} className="badge badge-amber" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                            📅 {dateStr}
                                                            <button
                                                                type="button"
                                                                style={{ color: "var(--rose-600)", padding: 0 }}
                                                                onClick={() => handleRemoveLeave(doc._id, dateStr)}
                                                            >
                                                                <X size={13} />
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null
                                    ))}

                                    {doctors.every(d => !d.leaveDays || d.leaveDays.length === 0) && (
                                        <p style={{ color: "var(--slate-500)", textAlign: "center", padding: "2rem" }}>
                                            No active doctor leaves on schedule.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 3: AFFECTED APPOINTMENTS AUDIT
                        ========================================================== */}
                    {activeTab === "affected_appts" && (
                        <div className="card" style={{ padding: "0", overflowX: "auto" }}>
                            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.875rem" }}>
                                <thead>
                                    <tr style={{ background: "var(--slate-50)", borderBottom: "1px solid var(--border-light)", color: "var(--slate-600)", fontWeight: "600" }}>
                                        <th style={{ padding: "0.85rem 1.25rem" }}>Patient Name</th>
                                        <th style={{ padding: "0.85rem 1.25rem" }}>Patient Email</th>
                                        <th style={{ padding: "0.85rem 1.25rem" }}>Doctor</th>
                                        <th style={{ padding: "0.85rem 1.25rem" }}>Date & Time</th>
                                        <th style={{ padding: "0.85rem 1.25rem" }}>Reason</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {affectedAppointments.map(appt => (
                                        <tr key={appt._id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                                            <td style={{ padding: "0.85rem 1.25rem", fontWeight: "600", color: "var(--slate-900)" }}>{appt.patient?.name}</td>
                                            <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-600)" }}>{appt.patient?.email}</td>
                                            <td style={{ padding: "0.85rem 1.25rem" }}>{appt.doctor?.name} ({appt.doctor?.specialisation})</td>
                                            <td style={{ padding: "0.85rem 1.25rem" }}>📅 {appt.date} at {appt.time}</td>
                                            <td style={{ padding: "0.85rem 1.25rem" }}>
                                                <span className="badge badge-amber">{appt.cancelReason || "Doctor Leave"}</span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {affectedAppointments.length === 0 && (
                                <div style={{ padding: "3rem", textAlign: "center", color: "var(--slate-500)" }}>
                                    <CheckCircle2 size={36} style={{ margin: "0 auto 0.75rem", color: "var(--emerald-600)" }} />
                                    <p>No bookings currently affected by doctor leaves.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ==========================================================
                        TAB 4: NOTIFICATION QUEUE HEALTH
                        ========================================================== */}
                    {activeTab === "system_queue" && (
                        <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
                                <div style={{ display: "flex", gap: "1rem" }}>
                                    <div className="card" style={{ padding: "0.75rem 1.25rem", textAlign: "center" }}>
                                        <strong style={{ fontSize: "1.25rem", color: "var(--emerald-600)", display: "block" }}>{notificationStats.sent || 0}</strong>
                                        <span style={{ fontSize: "0.75rem", color: "var(--slate-500)" }}>Delivered</span>
                                    </div>
                                    <div className="card" style={{ padding: "0.75rem 1.25rem", textAlign: "center" }}>
                                        <strong style={{ fontSize: "1.25rem", color: "var(--primary-600)", display: "block" }}>{notificationStats.pending || 0}</strong>
                                        <span style={{ fontSize: "0.75rem", color: "var(--slate-500)" }}>Pending</span>
                                    </div>
                                    <div className="card" style={{ padding: "0.75rem 1.25rem", textAlign: "center" }}>
                                        <strong style={{ fontSize: "1.25rem", color: "var(--amber-600)", display: "block" }}>{notificationStats.retrying || 0}</strong>
                                        <span style={{ fontSize: "0.75rem", color: "var(--slate-500)" }}>Retrying</span>
                                    </div>
                                </div>

                                <button className="btn btn-primary" onClick={handleTriggerRetries}>
                                    <Send size={15} /> Process Redelivery Queue
                                </button>
                            </div>

                            <div className="card" style={{ padding: "0", overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.875rem" }}>
                                    <thead>
                                        <tr style={{ background: "var(--slate-50)", borderBottom: "1px solid var(--border-light)", color: "var(--slate-600)", fontWeight: "600" }}>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Recipient</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Type</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Subject</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Status</th>
                                            <th style={{ padding: "0.85rem 1.25rem" }}>Retries</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {notificationLogs.slice(0, 25).map(n => (
                                            <tr key={n._id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                                                <td style={{ padding: "0.85rem 1.25rem", fontWeight: "600", color: "var(--slate-900)" }}>{n.recipientEmail || n.user?.email || "In-App User"}</td>
                                                <td style={{ padding: "0.85rem 1.25rem" }}>
                                                    <span className="badge badge-slate">{n.type}</span>
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-700)" }}>{n.subject}</td>
                                                <td style={{ padding: "0.85rem 1.25rem" }}>
                                                    <span className={`badge ${n.status === "SENT" ? "badge-emerald" : n.status === "FAILED" ? "badge-rose" : "badge-amber"}`}>
                                                        {n.status}
                                                    </span>
                                                </td>
                                                <td style={{ padding: "0.85rem 1.25rem", color: "var(--slate-500)" }}>{n.retryCount} / 3</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* ==========================================================
                ADD DOCTOR MODAL
                ========================================================== */}
            {showAddDoctorModal && (
                <div className="modal-backdrop">
                    <div className="modal-dialog-card" style={{ maxWidth: "680px" }}>
                        <div className="modal-header">
                            <div className="modal-title-box">
                                <h3 className="modal-title">Register New Doctor</h3>
                                <span className="modal-subtitle">Provisions doctor directory record and user account</span>
                            </div>
                            <button className="modal-close-btn" onClick={() => setShowAddDoctorModal(false)}><X size={20} /></button>
                        </div>

                        <div className="modal-body-scroll">
                            {docFormError && (
                                <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                    {docFormError}
                                </div>
                            )}

                            {docFormSuccess && (
                                <div style={{ padding: "0.75rem 1rem", background: "var(--emerald-50)", border: "1px solid var(--emerald-100)", color: "var(--emerald-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                    {docFormSuccess}
                                </div>
                            )}

                            <form onSubmit={handleCreateDoctor}>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                                    <div className="form-group">
                                        <label>Doctor Full Name *</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="e.g. Dr. Rajesh Sharma"
                                            value={docForm.name}
                                            onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Email *</label>
                                        <input
                                            type="email"
                                            className="form-input"
                                            placeholder="dr.sharma@health.com"
                                            value={docForm.email}
                                            onChange={(e) => setDocForm({ ...docForm, email: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                                    <div className="form-group">
                                        <label>Specialization *</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="e.g. Cardiology, Dermatology"
                                            value={docForm.specialisation}
                                            onChange={(e) => setDocForm({ ...docForm, specialisation: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Initial Password *</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={docForm.password}
                                            onChange={(e) => setDocForm({ ...docForm, password: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
                                    <div className="form-group">
                                        <label>Start Time</label>
                                        <input
                                            type="time"
                                            className="form-input"
                                            value={docForm.start}
                                            onChange={(e) => setDocForm({ ...docForm, start: e.target.value })}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>End Time</label>
                                        <input
                                            type="time"
                                            className="form-input"
                                            value={docForm.end}
                                            onChange={(e) => setDocForm({ ...docForm, end: e.target.value })}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Slot Duration (Min)</label>
                                        <select
                                            className="form-select"
                                            value={docForm.slotDuration}
                                            onChange={(e) => setDocForm({ ...docForm, slotDuration: Number(e.target.value) })}
                                        >
                                            <option value={15}>15 mins</option>
                                            <option value={20}>20 mins</option>
                                            <option value={30}>30 mins</option>
                                            <option value={45}>45 mins</option>
                                            <option value={60}>60 mins</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="modal-footer" style={{ padding: "1rem 0 0 0", background: "transparent" }}>
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowAddDoctorModal(false)}>Cancel</button>
                                    <button type="submit" className="btn btn-primary">Create Doctor Profile</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}