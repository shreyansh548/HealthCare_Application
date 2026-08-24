import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { HeartPulse, Lock, Mail, User, Phone, ArrowRight } from "lucide-react";

export default function Register() {
    const navigate = useNavigate();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleRegister = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const res = await api.post("/users/register", {
                name,
                email,
                password,
                phone
            });

            localStorage.setItem("token", res.data.token);
            localStorage.setItem("user", JSON.stringify(res.data.user));
            navigate("/patient");
        } catch (err) {
            setError(err.response?.data?.message || "Registration failed. Please check your information.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg-app)", padding: "1.5rem" }}>
            <div className="card" style={{ width: "100%", maxWidth: "480px", padding: "2.25rem", boxShadow: "var(--shadow-xl)" }}>
                <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
                    <div className="brand-logo-icon" style={{ width: "48px", height: "48px", margin: "0 auto 0.75rem" }}>
                        <HeartPulse size={28} />
                    </div>
                    <h1 style={{ fontSize: "1.5rem", color: "var(--slate-900)" }}>Create Patient Account</h1>
                    <p style={{ fontSize: "0.875rem", color: "var(--slate-500)", marginTop: "0.25rem" }}>
                        Join CarePulse for seamless appointment scheduling & follow-up care
                    </p>
                </div>

                {error && (
                    <div style={{ padding: "0.75rem 1rem", background: "var(--rose-50)", border: "1px solid var(--rose-200)", color: "var(--rose-700)", borderRadius: "var(--radius-md)", fontSize: "0.85rem", marginBottom: "1.25rem" }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleRegister}>
                    <div className="form-group">
                        <label>Full Name *</label>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="e.g. Sarah Jenkins"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Email Address *</label>
                        <input
                            type="email"
                            className="form-input"
                            placeholder="e.g. sarah@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Phone Number (Optional)</label>
                        <input
                            type="tel"
                            className="form-input"
                            placeholder="+1 (555) 000-0000"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label>Password *</label>
                        <input
                            type="password"
                            className="form-input"
                            placeholder="Minimum 6 characters"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ width: "100%", padding: "0.75rem", marginTop: "0.75rem" }}
                        disabled={loading}
                    >
                        {loading ? "Creating Account..." : "Create Patient Account"}
                        <ArrowRight size={16} />
                    </button>
                </form>

                <div style={{ textAlign: "center", marginTop: "1.25rem", fontSize: "0.85rem", color: "var(--slate-600)" }}>
                    Already registered?{" "}
                    <Link to="/login" style={{ color: "var(--primary-600)", fontWeight: "600" }}>
                        Sign in here
                    </Link>
                </div>
            </div>
        </div>
    );
}