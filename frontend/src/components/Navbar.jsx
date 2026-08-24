import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import api from "../api";
import { 
    Calendar, 
    Bell, 
    LogOut, 
    User, 
    ShieldCheck, 
    Stethoscope, 
    Activity, 
    CheckCircle2, 
    Clock, 
    AlertTriangle,
    X,
    ExternalLink
} from "lucide-react";

export default function Navbar({ activePortal = "patient", onRefresh }) {
    const navigate = useNavigate();
    const location = useLocation();
    const [user, setUser] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [showNotifications, setShowNotifications] = useState(false);
    const [calendarConnected, setCalendarConnected] = useState(false);
    const [loadingCal, setLoadingCal] = useState(false);

    useEffect(() => {
        const savedUser = localStorage.getItem("user");
        if (savedUser) {
            try {
                setUser(JSON.parse(savedUser));
            } catch (e) {}
        }
        loadNotifications();
        checkCalendarStatus();

        // Check if redirected from Google OAuth
        const params = new URLSearchParams(window.location.search);
        if (params.get("calendar") === "connected") {
            setCalendarConnected(true);
        }
    }, [location]);

    const loadNotifications = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) return;
            const res = await api.get("/notifications/my");
            setNotifications(res.data.notifications || []);
            setUnreadCount(res.data.unreadCount || 0);
        } catch (e) {
            // silent
        }
    };

    const checkCalendarStatus = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) return;
            const res = await api.get("/calendar/status");
            setCalendarConnected(res.data.isConnected);
        } catch (e) {
            // silent
        }
    };

    const handleConnectCalendar = async () => {
        setLoadingCal(true);
        try {
            // 1-Click Sandbox Connect
            const res = await api.post("/calendar/connect-mock");
            setCalendarConnected(true);
            alert("✓ Google Calendar connected successfully in sandbox mode! Events will now sync automatically.");
            if (onRefresh) onRefresh();
        } catch (e) {
            alert("Failed to connect Google Calendar: " + (e.response?.data?.message || e.message));
        } finally {
            setLoadingCal(false);
        }
    };

    const handleDisconnectCalendar = async () => {
        if (!confirm("Are you sure you want to disconnect Google Calendar?")) return;
        setLoadingCal(true);
        try {
            await api.post("/calendar/disconnect");
            setCalendarConnected(false);
            alert("Google Calendar disconnected.");
            if (onRefresh) onRefresh();
        } catch (e) {
            alert("Failed to disconnect calendar");
        } finally {
            setLoadingCal(false);
        }
    };

    const markAllRead = async () => {
        try {
            await api.put("/notifications/mark-all-read");
            setUnreadCount(0);
            setNotifications(notifications.map(n => ({ ...n, read: true })));
        } catch (e) {}
    };

    const markSingleRead = async (id) => {
        try {
            await api.put(`/notifications/${id}/read`);
            setNotifications(notifications.map(n => n._id === id ? ({ ...n, read: true }) : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (e) {}
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate("/login");
    };

    const roleBadgeColor = {
        admin: "bg-purple-500/20 text-purple-300 border-purple-500/30",
        doctor: "bg-teal-500/20 text-teal-300 border-teal-500/30",
        patient: "bg-blue-500/20 text-blue-300 border-blue-500/30"
    };

    return (
        <header className="navbar-container">
            <div className="navbar-inner">
                {/* Brand Logo */}
                <div className="navbar-brand" onClick={() => navigate(`/${user?.role || "patient"}`)}>
                    <div className="brand-icon-wrapper">
                        <Activity className="brand-icon" />
                    </div>
                    <div className="brand-text">
                        <span className="brand-title">CarePulse</span>
                        <span className="brand-subtitle">Healthcare Manager</span>
                    </div>
                </div>

                {/* Center Portal Switcher / Breadcrumbs */}
                <div className="portal-pill-container">
                    <span className="portal-pill active">
                        {user?.role === "admin" && <ShieldCheck size={16} />}
                        {user?.role === "doctor" && <Stethoscope size={16} />}
                        {user?.role === "patient" && <User size={16} />}
                        <span>{user?.role ? user.role.toUpperCase() + " PORTAL" : "HEALTHCARE"}</span>
                    </span>
                </div>

                {/* Right Action Controls */}
                <div className="navbar-actions">
                    {/* Google Calendar Sync Button */}
                    <button 
                        className={`gcal-btn ${calendarConnected ? "connected" : ""}`}
                        onClick={calendarConnected ? handleDisconnectCalendar : handleConnectCalendar}
                        disabled={loadingCal}
                        title={calendarConnected ? "Google Calendar Connected (Click to Disconnect)" : "Click to Connect Google Calendar"}
                    >
                        <Calendar size={16} className="gcal-icon" />
                        <span className="gcal-text">
                            {loadingCal ? "Syncing..." : calendarConnected ? "G-Calendar Synced" : "Connect G-Calendar"}
                        </span>
                        <span className={`status-dot ${calendarConnected ? "active" : ""}`}></span>
                    </button>

                    {/* Notification Bell */}
                    <div className="notification-wrapper">
                        <button 
                            className="notif-btn" 
                            onClick={() => setShowNotifications(!showNotifications)}
                            aria-label="Notifications"
                        >
                            <Bell size={18} />
                            {unreadCount > 0 && (
                                <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>
                            )}
                        </button>

                        {/* Notifications Dropdown Tray */}
                        {showNotifications && (
                            <div className="notif-dropdown glass-panel">
                                <div className="notif-header">
                                    <div className="notif-title-row">
                                        <h4>Notifications</h4>
                                        <span className="notif-count-chip">{notifications.length}</span>
                                    </div>
                                    <div className="notif-action-row">
                                        {unreadCount > 0 && (
                                            <button className="mark-read-btn" onClick={markAllRead}>
                                                Mark all read
                                            </button>
                                        )}
                                        <button className="close-dropdown-btn" onClick={() => setShowNotifications(false)}>
                                            <X size={16} />
                                        </button>
                                    </div>
                                </div>

                                <div className="notif-list">
                                    {notifications.length === 0 ? (
                                        <div className="notif-empty">
                                            <Bell size={28} className="text-slate-500" />
                                            <p>No notifications yet</p>
                                        </div>
                                    ) : (
                                        notifications.slice(0, 8).map(notif => (
                                            <div 
                                                key={notif._id} 
                                                className={`notif-item ${!notif.read ? "unread" : ""}`}
                                                onClick={() => markSingleRead(notif._id)}
                                            >
                                                <div className="notif-item-icon">
                                                    {notif.type.includes("leave") ? <AlertTriangle size={16} className="text-amber-400" /> :
                                                     notif.type.includes("medication") ? <Activity size={16} className="text-teal-400" /> :
                                                     notif.type.includes("cancellation") ? <X size={16} className="text-rose-400" /> :
                                                     <CheckCircle2 size={16} className="text-blue-400" />}
                                                </div>
                                                <div className="notif-item-content">
                                                    <div className="notif-item-subject">{notif.subject}</div>
                                                    <div className="notif-item-message">{notif.message}</div>
                                                    <div className="notif-item-time">
                                                        <Clock size={11} />
                                                        <span>{new Date(notif.createdAt).toLocaleDateString()} at {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* User Profile Pill */}
                    <div className="user-profile-pill">
                        <div className="user-avatar">
                            {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
                        </div>
                        <div className="user-details">
                            <span className="user-name">{user?.name || "User"}</span>
                            <span className="user-role-label">{user?.role || "Member"}</span>
                        </div>
                    </div>

                    {/* Logout Button */}
                    <button className="logout-button" onClick={handleLogout} title="Sign Out">
                        <LogOut size={18} />
                    </button>
                </div>
            </div>
        </header>
    );
}
