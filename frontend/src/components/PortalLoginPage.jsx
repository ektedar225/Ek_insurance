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
  MonitorCheck,
  ClipboardList,
} from "lucide-react";
import { apiFetch, setToken } from "../utils/api";
import {
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  isFirebaseConfigured,
} from "../utils/firebase";

const PORTAL_META = {
  admin: {
    title: "Admin Portal",
    subtitle: "Manage plans, rating, underwriting rules, knowledge base, users and platform settings.",
    loginHeading: "Admin Login",
    defaultEmail: "admin@ekinsurance.example",
    checklist: [
      "Plan & Product Management",
      "Rating Engine Configuration",
      "Knowledge Base (RAG)",
      "Users & Roles",
      "Audit & Governance",
    ],
    quickUsers: [{ label: "Admin (admin@ekinsurance.example)", email: "admin@ekinsurance.example" }],
  },
  claims_staff: {
    title: "Claims Staff Portal",
    subtitle: "Review claims, check eligibility, request documents and make decisions.",
    loginHeading: "Claims Staff Login",
    defaultEmail: "sunil.pawar@ekinsurance.example",
    checklist: [
      "Claims Queue & Processing",
      "Eligibility Check (AI Assisted)",
      "Document Verification",
      "Approvals (Up to ₹1,00,000)",
      "Escalate to Senior Manager",
    ],
    quickUsers: [
      { label: "Claims Officer (sunil.pawar@ekinsurance.example)", email: "sunil.pawar@ekinsurance.example" },
      { label: "Senior Claims Manager (rahul.verma@ekinsurance.example)", email: "rahul.verma@ekinsurance.example" },
      { label: "Underwriter (meena.iyer@ekinsurance.example)", email: "meena.iyer@ekinsurance.example" },
    ],
  },
};

export default function PortalLoginPage({ portal = "admin", onAuthSuccess, onBackHome }) {
  const meta = PORTAL_META[portal] || PORTAL_META.admin;
  const [email, setEmail] = useState(meta.defaultEmail);
  const [password, setPassword] = useState("Demo@1234");
  const [showPw, setShowPw] = useState(false);
  const [useFirebase, setUseFirebase] = useState(false);
  const [backendFirebaseOk, setBackendFirebaseOk] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const frontendFirebaseReady = isFirebaseConfigured();

  useEffect(() => {
    setEmail(meta.defaultEmail);
    setError("");
  }, [portal, meta.defaultEmail]);

  useEffect(() => {
    apiFetch("/api/auth/firebase-status")
      .then((d) => setBackendFirebaseOk(Boolean(d.firebase_enabled)))
      .catch(() => setBackendFirebaseOk(false));
  }, []);

  const handlePortalSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (useFirebase) {
        if (!frontendFirebaseReady) {
          throw new Error("Firebase Web Config not set yet. Add VITE_FIREBASE_* keys or sign in with standard credentials.");
        }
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

  const handleQuickDemo = async (demoEmail) => {
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: demoEmail, password: "Demo@1234" }),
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
    <div style={{ maxWidth: 1020, margin: "24px auto", padding: "0 12px" }}>
      <div
        className="card"
        style={{
          padding: 36,
          background: "linear-gradient(135deg, #f4f8ff 0%, #eef5ff 55%, #ffffff 100%)",
          display: "grid",
          gridTemplateColumns: "1.05fr 0.95fr",
          gap: 36,
          alignItems: "center",
        }}
      >
        {/* Left Portal Info Column */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 22 }}>
            <div className="brand-icon">EK</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 20, color: "var(--navy)" }}>SecureShield</div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Insurance Marketplace</div>
            </div>
          </div>

          <h1 style={{ margin: "0 0 10px", fontSize: 32, color: "var(--navy)", fontWeight: 800 }}>{meta.title}</h1>
          <p style={{ margin: "0 0 22px", fontSize: 15, color: "var(--muted)", maxWidth: 420 }}>{meta.subtitle}</p>

          <div style={{ display: "flex", gap: 20, alignItems: "center", marginBottom: 18 }}>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: 20,
                background: "#e0ecff",
                display: "grid",
                placeItems: "center",
                color: "var(--primary)",
                flexShrink: 0,
              }}
            >
              {portal === "admin" ? <MonitorCheck size={46} /> : <ClipboardList size={46} />}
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

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8 }}>
              Quick Demo Sign-In ({portal === "admin" ? "Admin" : "Staff Roles"}):
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {meta.quickUsers.map((u) => (
                <button
                  key={u.email}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleQuickDemo(u.email)}
                  disabled={loading}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Login Box */}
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
            <div style={{ marginTop: 6, display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
              <span className={`badge ${frontendFirebaseReady && backendFirebaseOk ? "badge-green" : "badge-blue"}`}>
                <Flame size={12} /> Firebase Auth {frontendFirebaseReady ? "SDK Ready" : "Configurable"}
              </span>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="label">Email</label>
            <div style={{ position: "relative" }}>
              <Mail size={16} color="#64748b" style={{ position: "absolute", left: 12, top: 12 }} />
              <input
                className="input"
                style={{ paddingLeft: 38 }}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="label">Password</label>
            <div style={{ position: "relative" }}>
              <Lock size={16} color="#64748b" style={{ position: "absolute", left: 12, top: 12 }} />
              <input
                className="input"
                style={{ paddingLeft: 38, paddingRight: 38 }}
                type={showPw ? "text" : "password"}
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

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--muted)", marginBottom: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={useFirebase} onChange={(e) => setUseFirebase(e.target.checked)} />
            Authenticate via Firebase Email/Password ID Token
          </label>

          {error && (
            <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "9px 12px", borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "11px 16px", fontSize: 15 }} disabled={loading}>
            {loading ? "Signing in..." : "Login"}
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ width: "100%", marginTop: 10, fontSize: 13.5 }}
            onClick={handleGoogleFirebase}
            disabled={loading || !frontendFirebaseReady}
            title={frontendFirebaseReady ? "Sign in using Google via Firebase Auth" : "Configure Firebase keys in .env or Admin Settings to enable Google Sign-In"}
          >
            <Flame size={15} color="#ea580c" /> Sign in with Google (Firebase)
          </button>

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
