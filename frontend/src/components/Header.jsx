import React, { useState, useEffect, useRef } from "react";
import api from "../api";
import { 
    Menu, 
    Bell, 
    Calendar, 
    Check, 
    ChevronDown, 
    User, 
    LogOut, 
    CheckCircle2, 
    Clock, 
    Pill,
    X,
    ExternalLink
} from "lucide-react";

export default function Header({ 
    pageTitle = "Dashboard", 
    role = "patient", 
    user = null, 
    notifications = [], 
    unreadCount = 0, 
    onOpenNotificationsTab = () => {},
    onRefresh = () => {},
    onToggleMobile = () => {},
    onLogout = () => {}
}) {
    const [showNotifDropdown, setShowNotifDropdown] = useState(false);
    const [calendarConnected, setCalendarConnected] = useState(false);
    const [calendarLoading, setCalendarLoading] = useState(false);
    const notifRef = useRef(null);

    useEffect(() => {
        checkCalendarStatus();

        // Close dropdown when clicked outside
        const handleClickOutside = (event) => {
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setShowNotifDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const checkCalendarStatus = async () => {
        try {
            const res = await api.get("/calendar/status");
            setCalendarConnected(res.data.isConnected);
        } catch (e) {
            // Ignore error
        }
    };

    const handleConnectCalendar = async () => {
        setCalendarLoading(true);
        try {
            const res = await api.post("/calendar/connect-mock");
            if (res.data.success) {
                setCalendarConnected(true);
                alert("✓ Google Calendar connected successfully (Sandbox Sync Active).");
                onRefresh();
            }
        } catch (e) {
            alert("Failed to connect Google Calendar.");
        } finally {
            setCalendarLoading(false);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await api.put("/notifications/mark-all-read");
            onRefresh();
        } catch (e) {
            console.error("Failed to mark notifications read:", e);
        }
    };

    return (
        <header className="app-top-header">
            {/* Left Header Title & Mobile Toggle */}
            <div className="header-left">
                <button className="mobile-menu-toggle" onClick={onToggleMobile} aria-label="Toggle Navigation">
                    <Menu size={22} />
                </button>
                <div className="header-breadcrumb">
                    <span style={{ textTransform: "capitalize", fontWeight: "600" }}>{role} Portal</span>
                    <span>/</span>
                    <h2 className="header-page-title">{pageTitle}</h2>
                </div>
            </div>

            {/* Right Header Elements */}
            <div className="header-right">
                {/* Google Calendar Connection Status Pill */}
                <button
                    className={`gcal-header-pill ${calendarConnected ? "connected" : ""}`}
                    onClick={calendarConnected ? null : handleConnectCalendar}
                    disabled={calendarLoading}
                    title={calendarConnected ? "Google Calendar Synchronized" : "Click to connect Google Calendar"}
                >
                    <Calendar size={15} />
                    <span className="gcal-dot" />
                    <span>{calendarLoading ? "Syncing..." : calendarConnected ? "G-Calendar Synced" : "Connect G-Cal"}</span>
                </button>

                {/* Notifications Bell Dropdown */}
                <div className="header-notif-wrapper" ref={notifRef}>
                    <button
                        className="header-icon-btn"
                        onClick={() => setShowNotifDropdown(!showNotifDropdown)}
                        aria-label="View notifications"
                    >
                        <Bell size={18} />
                        {unreadCount > 0 && <span className="notif-badge-dot" />}
                    </button>

                    {showNotifDropdown && (
                        <div className="notif-dropdown-tray">
                            <div className="notif-tray-header">
                                <strong style={{ fontSize: "0.9rem", color: "var(--slate-900)" }}>
                                    Notifications ({unreadCount} new)
                                </strong>
                                {unreadCount > 0 && (
                                    <button 
                                        className="btn-ghost" 
                                        style={{ fontSize: "0.75rem", padding: "0.2rem 0.5rem" }}
                                        onClick={handleMarkAllRead}
                                    >
                                        Mark all read
                                    </button>
                                )}
                            </div>

                            <div className="notif-tray-list">
                                {notifications.slice(0, 5).map((n) => (
                                    <div 
                                        key={n._id} 
                                        className={`notif-tray-item ${!n.isRead ? "unread" : ""}`}
                                        onClick={() => {
                                            setShowNotifDropdown(false);
                                            onOpenNotificationsTab();
                                        }}
                                    >
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                            <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--primary-700)" }}>
                                                {n.type || "ALERT"}
                                            </span>
                                            <span style={{ fontSize: "0.7rem", color: "var(--slate-400)" }}>
                                                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        <span style={{ fontSize: "0.82rem", fontWeight: "600", color: "var(--slate-900)" }}>
                                            {n.subject}
                                        </span>
                                        <p style={{ fontSize: "0.78rem", color: "var(--slate-600)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                            {n.body}
                                        </p>
                                    </div>
                                ))}

                                {notifications.length === 0 && (
                                    <p style={{ textAlign: "center", color: "var(--slate-500)", fontSize: "0.85rem", padding: "1.5rem 0" }}>
                                        No notifications yet.
                                    </p>
                                )}
                            </div>

                            <div style={{ padding: "0.5rem", borderTop: "1px solid var(--border-light)", textAlign: "center" }}>
                                <button 
                                    className="btn-ghost" 
                                    style={{ width: "100%", fontSize: "0.8rem", justifyContent: "center" }}
                                    onClick={() => {
                                        setShowNotifDropdown(false);
                                        onOpenNotificationsTab();
                                    }}
                                >
                                    View All Notifications
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* User Avatar Summary Header Pill */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", padding: "0.3rem 0.6rem", borderRadius: "var(--radius-full)", backgroundColor: "var(--slate-50)", border: "1px solid var(--border-light)" }}>
                    <div className="sidebar-user-avatar" style={{ width: "30px", height: "30px", fontSize: "0.8rem" }}>
                        {user?.name?.charAt(0)?.toUpperCase() || "U"}
                    </div>
                    <span style={{ fontSize: "0.82rem", fontWeight: "600", color: "var(--slate-900)", maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {user?.name || "User"}
                    </span>
                </div>
            </div>
        </header>
    );
}
