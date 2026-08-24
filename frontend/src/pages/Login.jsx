import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { HeartPulse, Lock, Mail, Shield, Stethoscope, User, ArrowRight } from "lucide-react";

export default function Login() {
    const navigate = useNavigate();
    const [role, setRole] = useState("patient");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [backendStatus, setBackendStatus] = useState({ checking: true, online: false, db: "unknown", url: "" });

    React.useEffect(() => {
        const checkBackendHealth = async () => {
            const currentUrl = api.defaults.baseURL || "http://localhost:5000/api";
            try {
                const res = await api.get("/health", { timeout: 4000 });
                if (res.data && res.data.status === "ok") {
                    setBackendStatus({ checking: false, online: true, db: res.data.database, url: currentUrl });
                } else {
                    setBackendStatus({ checking: false, online: true, db: "connected", url: currentUrl });
                }
            } catch {
                setBackendStatus({ checking: false, online: false, db: "disconnected", url: currentUrl });
            }
        };

        checkBackendHealth();
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const res = await api.post("/users/login", {
                email,
                password,
                role
            });

            localStorage.setItem("token", res.data.token);
            localStorage.setItem("user", JSON.stringify(res.data.user));

            if (res.data.user.role === "admin") {
                navigate("/admin");
            } else if (res.data.user.role === "doctor") {
                navigate("/doctor");
            } else {
                navigate("/patient");
            }
        } catch (err) {
            if (!err.response) {
                setError(`🔌 Cannot reach Backend API at ${api.defaults.baseURL || "http://localhost:5000/api"}. Make sure your backend server is running and VITE_API_URL is set.`);
            } else if (err.response.status === 403) {
                setError(err.response.data?.message || `Access denied: role mismatch. Please select the correct role tab above.`);
            } else {
                setError(err.response.data?.message || "Invalid email or password. Please verify credentials.");
            }
        } finally {
            setLoading(false);
        }
    };

    const fillDemo = (demoEmail, demoRole) => {
        setEmail(demoEmail);
        setPassword("Password123!");
        setRole(demoRole);
        setError("");
    };

    return (
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg-app)", padding: "1.5rem" }}>
            <div className="card" style={{ width: "100%", maxWidth: "460px", padding: "2.25rem", boxShadow: "var(--shadow-xl)" }}>
                {/* Brand Header */}
                <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
                    <div className="brand-logo-icon" style={{ width: "48px", height: "48px", margin: "0 auto 0.75rem" }}>
                        <HeartPulse size={28} />
                    </div>
                    <h1 style={{ fontSize: "1.5rem", color: "var(--slate-900)" }}>CarePulse Health</h1>
                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", marginTop: "0.25rem" }}>
                        Healthcare Appointment & Follow-up Platform
                    </p>

                    {/* Backend API Status Indicator */}
                    <div style={{ marginTop: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.25rem 0.65rem", borderRadius: "999px", fontSize: "0.72rem", fontWeight: "600", backgroundColor: backendStatus.checking ? "var(--slate-100)" : backendStatus.online ? "#ecfdf5" : "#fef2f2", color: backendStatus.checking ? "var(--slate-600)" : backendStatus.online ? "#047857" : "#b91c1c", border: `1px solid ${backendStatus.checking ? "var(--slate-200)" : backendStatus.online ? "#a7f3d0" : "#fecaca"}` }}>
                        <span style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: backendStatus.checking ? "#94a3b8" : backendStatus.online ? "#10b981" : "#ef4444", display: "inline-block" }}></span>
                        {backendStatus.checking ? "Checking API..." : backendStatus.online ? `API Online (${backendStatus.db === "connected" ? "DB Connected" : "Connecting DB"})` : "API Offline (Check URL)"}
                    </div>
                </div>

                {/* Role Tabs */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", padding: "0.3rem", background: "var(--slate-100)", borderRadius: "var(--radius-md)", marginBottom: "1.5rem" }}>
                    <button
                        type="button"
                        className={`btn ${role === "patient" ? "btn-primary" : "btn-ghost"}`}
                        style={{ padding: "0.45rem", fontSize: "0.8rem", borderRadius: "var(--radius-sm)" }}
                        onClick={() => { setRole("patient"); setError(""); }}
                    >
                        <User size={14} /> Patient
                    </button>
                    <button
                        type="button"
                        className={`btn ${role === "doctor" ? "btn-primary" : "btn-ghost"}`}
                        style={{ padding: "0.45rem", fontSize: "0.8rem", borderRadius: "var(--radius-sm)" }}
                        onClick={() => { setRole("doctor"); setError(""); }}
                    >
                        <Stethoscope size={14} /> Doctor
                    </button>
                    <button
                        type="button"
                        className={`btn ${role === "admin" ? "btn-primary" : "btn-ghost"}`}
                        style={{ padding: "0.45rem", fontSize: "0.8rem", borderRadius: "var(--radius-sm)" }}
                        onClick={() => { setRole("admin"); setError(""); }}
                    >
                        <Shield size={14} /> Admin
                    </button>
                </div>

                {error && (
                    <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1.25rem" }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleLogin}>
                    <div className="form-group">
                        <label>Email Address</label>
                        <input
                            type="email"
                            className="form-input"
                            placeholder={`Enter ${role} email`}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Password</label>
                        <input
                            type="password"
                            className="form-input"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ width: "100%", padding: "0.75rem", marginTop: "0.5rem" }}
                        disabled={loading}
                    >
                        {loading ? "Authenticating..." : `Sign In to ${role.toUpperCase()} Portal`}
                        <ArrowRight size={16} />
                    </button>
                </form>

                {/* Quick 1-Click Demo Fill */}
                <div style={{ marginTop: "1.5rem", padding: "1rem", background: "var(--slate-50)", borderRadius: "var(--radius-md)", border: "1px solid var(--border-light)" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: "700", textTransform: "uppercase", color: "var(--slate-500)", display: "block", marginBottom: "0.5rem" }}>
                        ⚡ 1-Click Quick Demo Access
                    </span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => fillDemo("patient.sarah@health.com", "patient")}
                        >
                            👤 Patient (Sarah)
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => fillDemo("dr.sharma@health.com", "doctor")}
                        >
                            🩺 Dr. Sharma (Cardio)
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => fillDemo("dr.chen@health.com", "doctor")}
                        >
                            🩺 Dr. Chen (Derma)
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => fillDemo("admin@health.com", "admin")}
                        >
                            🛡️ Admin
                        </button>
                    </div>
                </div>

                <div style={{ textAlign: "center", marginTop: "1.25rem", fontSize: "0.85rem", color: "var(--slate-600)" }}>
                    Need a patient account?{" "}
                    <Link to="/register" style={{ color: "var(--primary-600)", fontWeight: "600" }}>
                        Register here
                    </Link>
                </div>
            </div>
        </div>
    );
}