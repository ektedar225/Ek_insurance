import { useEffect, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  Users,
  ArrowLeft,
  Flame,
  Link2,
  ArrowRightLeft,
} from "lucide-react";
import { AiAssistant, ClaimTracking } from "./Illustrations";
import { apiFetch, setToken } from "../utils/api";
import {
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  isFirebaseConfigured,
} from "../utils/firebase";

const PORTAL_META = {
  admin: {
    routePath: "/admin",
    otherRoutePath: "/claims-staff",
    otherLabel: "Go to Claims Staff Portal (/claims-staff)",
    title: "Admin Portal",
    subtitle: "Manage plans, rating, underwriting rules, knowledge base, users and platform settings.",
    loginHeading: "Admin Login",
    placeholderEmail: "admin@ekinsurance.com",
    checklist: [
      "Plan & Product Management",
      "Rating Engine Configuration",
      "Knowledge Base (RAG)",
      "Users & Roles",
      "Audit & Governance",
    ],
  },
  claims_staff: {
    routePath: "/claims-staff",
    otherRoutePath: "/admin",
    otherLabel: "Go to Admin Portal (/admin)",
    title: "Claims Staff Portal",
    subtitle: "Review claims, check eligibility, request documents and make decisions.",
    loginHeading: "Claims Staff Login",
    placeholderEmail: "claims.officer@ekinsurance.com",
    checklist: [
      "Claims Queue & Processing",
      "Eligibility Check (AI Assisted)",
      "Document Verification",
      "Approvals (Up to ₹1,00,000)",
      "Escalate to Senior Manager",
    ],
  },
};

export default function PortalLoginPage({ portal = "admin", onAuthSuccess, onBackHome, onSwitchPortal }) {
  const meta = PORTAL_META[portal] || PORTAL_META.admin;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const frontendFirebaseReady = isFirebaseConfigured();
  const fullPortalUrl = `${window.location.origin}${meta.routePath}`;

  useEffect(() => {
    setEmail("");
    setPassword("");
    setError("");
  }, [portal]);

  const handlePortalSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (frontendFirebaseReady) {
        const idToken = await firebaseSignInWithEmail(email.trim(), password);
        const res = await apiFetch("/api/auth/firebase", {
          method: "POST",
          body: JSON.stringify({ id_token: idToken, portal }),
        });
        setToken(res.access_token);
        onAuthSuccess(res.user);
      } else {
        const res = await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ identifier: email.trim(), password }),
        });
        if (portal === "admin" && res.user.role !== "admin") {
          throw new Error("This account does not have Admin role access.");
        }
        if (portal === "claims_staff" && res.user.role === "customer") {
          throw new Error("Customer accounts cannot access the Claims Staff Portal.");
        }
        setToken(res.access_token);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleFirebase = async () => {
    setError("");
    setLoading(true);
    try {
      const idToken = await firebaseSignInWithGoogle();
      const res = await apiFetch("/api/auth/firebase", {
        method: "POST",
        body: JSON.stringify({ id_token: idToken, portal }),
      });
      setToken(res.access_token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 1020, margin: "14px auto", padding: "0 12px" }}>
      <div
        className="card"
        style={{
          padding: 32,
          background: "linear-gradient(135deg, #f4f8ff 0%, #eef5ff 55%, #ffffff 100%)",
          display: "grid",
          gridTemplateColumns: "1.08fr 0.92fr",
          gap: 32,
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="brand-icon"><Shield size={19} strokeWidth={2.6} /></div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 19, color: "var(--navy)" }}>Ek Insurance</div>
                <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Insurance Marketplace</div>
              </div>
            </div>
            <span className="badge badge-blue">
              <Link2 size={12} /> {fullPortalUrl}
            </span>
          </div>

          <h1 style={{ margin: "0 0 8px", fontSize: 30, color: "var(--navy)", fontWeight: 800 }}>{meta.title}</h1>
          <p style={{ margin: "0 0 20px", fontSize: 14.5, color: "var(--muted)", maxWidth: 440 }}>{meta.subtitle}</p>

          <div style={{ display: "flex", gap: 22, alignItems: "center", marginBottom: 20 }}>
            <div style={{ width: 124, flexShrink: 0 }}>
              {portal === "admin" ? <AiAssistant /> : <ClaimTracking />}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {meta.checklist.map((item) => (
                <div key={item} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 14, color: "var(--navy)", fontWeight: 500 }}>
                  <Check size={16} color="#1a64db" strokeWidth={2.5} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {onSwitchPortal && (
            <div style={{ marginTop: 10 }}>
              <a
                href={meta.otherRoutePath}
                className="btn btn-ghost btn-sm"
                style={{ textDecoration: "none" }}
                onClick={(e) => {
                  e.preventDefault();
                  onSwitchPortal();
                }}
              >
                <ArrowRightLeft size={14} /> {meta.otherLabel}
              </a>
            </div>
          )}
        </div>

        <form
          onSubmit={handlePortalSubmit}
          style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: 18,
            padding: 28,
            boxShadow: "0 16px 40px rgba(14, 36, 68, 0.09)",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: 20 }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "var(--primary-light)",
                color: "var(--primary)",
                display: "grid",
                placeItems: "center",
                margin: "0 auto 10px",
              }}
            >
              {portal === "admin" ? <Shield size={24} /> : <Users size={24} />}
            </div>
            <h2 style={{ margin: 0, fontSize: 22, color: "var(--navy)" }}>{meta.loginHeading}</h2>
            <div style={{ marginTop: 6 }}>
              <span className="badge badge-green">
                <Flame size={12} /> Firebase Auth Connected
              </span>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="label">Login ID (Email)</label>
            <div style={{ position: "relative" }}>
              <Mail size={16} color="#64748b" style={{ position: "absolute", left: 12, top: 12 }} />
              <input
                className="input"
                style={{ paddingLeft: 38 }}
                type="email"
                placeholder={meta.placeholderEmail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="label">Password</label>
            <div style={{ position: "relative" }}>
              <Lock size={16} color="#64748b" style={{ position: "absolute", left: 12, top: 12 }} />
              <input
                className="input"
                style={{ paddingLeft: 38, paddingRight: 38 }}
                type={showPw ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                style={{ position: "absolute", right: 10, top: 9, background: "transparent", border: "none", cursor: "pointer", color: "#64748b" }}
                aria-label="Toggle password visibility"
              >
                {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {error && (
            <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "9px 12px", borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "11px 16px", fontSize: 15 }} disabled={loading}>
            {loading ? "Authenticating..." : "Login"}
          </button>

          {frontendFirebaseReady && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: "100%", marginTop: 10, fontSize: 13.5 }}
              onClick={handleGoogleFirebase}
              disabled={loading}
            >
              <Flame size={15} color="#ea580c" /> Sign in with Google
            </button>
          )}

          <div style={{ textAlign: "center", marginTop: 14 }}>
            <button type="button" className="nav-btn" onClick={onBackHome} style={{ fontSize: 13 }}>
              <ArrowLeft size={14} /> Back to Home
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
