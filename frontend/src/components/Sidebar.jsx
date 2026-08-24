import React from "react";
import { 
    Activity, 
    Calendar, 
    Users, 
    FileText, 
    Pill, 
    Clock, 
    Bell, 
    User, 
    Settings, 
    LogOut, 
    Building2, 
    CalendarOff, 
    AlertTriangle,
    Stethoscope,
    HeartPulse,
    CheckCircle2
} from "lucide-react";

export default function Sidebar({ 
    activeTab, 
    setActiveTab, 
    role = "patient", 
    user = null, 
    unreadCount = 0, 
    onLogout = () => {},
    mobileOpen = false,
    onCloseMobile = () => {}
}) {
    // Navigation items tailored by user role
    const getNavItems = () => {
        if (role === "doctor") {
            return [
                { id: "appointments", label: "Consultation Queue", icon: Calendar },
                { id: "completed_visits", label: "Completed Visits", icon: FileText },
                { id: "leave_schedule", label: "My Leave Schedule", icon: CalendarOff },
                { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
                { id: "profile", label: "My Profile", icon: User }
            ];
        }

        if (role === "admin") {
            return [
                { id: "doctors", label: "Doctor Profiles", icon: Building2 },
                { id: "leave_mgmt", label: "Leave Scheduling", icon: CalendarOff },
                { id: "affected_appts", label: "Affected Bookings", icon: AlertTriangle },
                { id: "system_queue", label: "Notification Queue", icon: Bell },
                { id: "profile", label: "Admin Profile", icon: User }
            ];
        }

        // Default Patient Navigation
        return [
            { id: "dashboard", label: "Dashboard", icon: Activity },
            { id: "find_doctors", label: "Find a Doctor", icon: Stethoscope },
            { id: "appointments", label: "My Appointments", icon: Calendar },
            { id: "visit_records", label: "Visit Records & AI", icon: FileText },
            { id: "prescriptions", label: "Prescriptions", icon: Pill },
            { id: "reminders", label: "Medication Reminders", icon: Clock },
            { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
            { id: "profile", label: "My Profile", icon: User }
        ];
    };

    const navItems = getNavItems();

    const handleSelect = (tabId) => {
        setActiveTab(tabId);
        onCloseMobile();
    };

    return (
        <>
            {/* Mobile Backdrop */}
            {mobileOpen && (
                <div 
                    className="modal-backdrop" 
                    style={{ zIndex: 39 }} 
                    onClick={onCloseMobile} 
                />
            )}

            <aside className={`app-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
                {/* Brand Logo Header */}
                <div className="sidebar-header">
                    <div className="brand-logo-icon">
                        <HeartPulse size={22} />
                    </div>
                    <div className="brand-text-block">
                        <span className="brand-title">CarePulse</span>
                        <span className="brand-subtitle">Healthcare Manager</span>
                    </div>
                </div>

                {/* Navigation Links */}
                <nav className="sidebar-nav">
                    <span className="nav-section-label">Main Menu</span>
                    {navItems.map((item) => {
                        const IconComponent = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                className={`sidebar-nav-item ${isActive ? "active" : ""}`}
                                onClick={() => handleSelect(item.id)}
                            >
                                <div className="nav-item-left">
                                    <IconComponent size={18} className="nav-icon" />
                                    <span>{item.label}</span>
                                </div>
                                {item.badge > 0 && (
                                    <span className="nav-badge-count">{item.badge}</span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                {/* Bottom User Card & Logout */}
                <div className="sidebar-footer">
                    <div className="sidebar-user-card">
                        <div className="sidebar-user-avatar">
                            {user?.name?.charAt(0)?.toUpperCase() || "U"}
                        </div>
                        <div className="sidebar-user-details">
                            <span className="sidebar-user-name">{user?.name || "Healthcare User"}</span>
                            <span className="sidebar-user-role">{role} Portal</span>
                        </div>
                    </div>

                    <button className="logout-nav-btn btn-ghost" onClick={onLogout}>
                        <LogOut size={16} />
                        <span>Sign Out</span>
                    </button>
                </div>
            </aside>
        </>
    );
}
