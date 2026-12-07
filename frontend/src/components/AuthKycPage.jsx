import { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck, UserPlus, LogIn, Flame } from "lucide-react";
import { apiFetch, setToken } from "../utils/api";
import { KycVerified, RegisterDesk } from "./Illustrations";
import { firebaseSignInWithGoogle, isFirebaseConfigured } from "../utils/firebase";

const DEMO_ACCOUNTS = [
  { label: "Neha Kulkarni (Customer)", email: "neha.kulkarni@example.com", role: "Customer" },
  { label: "Priya Nair (Customer • 2025.2)", email: "priya.nair@example.com", role: "Customer" },
  { label: "Sunil Pawar (Claims Officer ≤₹1L)", email: "sunil.pawar@ekinsurance.example", role: "Officer" },
  { label: "Rahul Verma (Sr. Claims Manager)", email: "rahul.verma@ekinsurance.example", role: "Manager" },
  { label: "Meena Iyer (Underwriter)", email: "meena.iyer@ekinsurance.example", role: "Underwriter" },
  { label: "SecureShield Admin", email: "admin@ekinsurance.example", role: "Admin" },
];

export default function AuthKycPage({ initialMode = "login", onAuthSuccess, onContinueToPlans }) {
  const [mode, setMode] = useState(initialMode); // login, register, kyc_verified
  const [verifiedUser, setVerifiedUser] = useState(null);

  // Login state
  const [identifier, setIdentifier] = useState("neha.kulkarni@example.com");
  const [loginPassword, setLoginPassword] = useState("Demo@1234");

  // Register state
  const [form, setForm] = useState({
    full_name: "",
    dob: "1991-03-14",
    mobile: "9876543299",
    email: "",
    pan: "",
    pin_code: "411013",
    city: "Pune",
    password: "",
    confirm_password: "",
    otp_code: "123456",
    terms_accepted: true,
    kyc_consent: true,
    renewal_reminders_opt_in: true,
  });

  const [otpVerifiedBadge, setOtpVerifiedBadge] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const validateRegisterInline = () => {
    const pan = form.pan.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
      return "PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F).";
    }
    if (!/^[1-9][0-9]{5}$/.test(form.pin_code.trim())) {
      return "PIN code must be a valid 6-digit Indian postal code.";
    }
    const dob = new Date(form.dob);
    const ageDiff = (Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (Number.isNaN(ageDiff) || ageDiff < 18) {
      return "Applicant must be at least 18 years old.";
    }
    if (form.password.length < 8 || !/[A-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return "Password must be at least 8 characters with uppercase, lowercase, and a digit.";
    }
    if (form.password !== form.confirm_password) {
      return "Password and Confirm Password do not match.";
    }
    if (!form.terms_accepted || !form.kyc_consent) {
      return "Terms & Privacy and KYC consent checkboxes are required.";
    }
    return "";
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier, password: loginPassword }),
      });
      setToken(res.access_token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (email) => {
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: email, password: "Demo@1234" }),
      });
      setToken(res.access_token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const inlineErr = validateRegisterInline();
    if (inlineErr) {
      setError(inlineErr);
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setToken(res.access_token);
      setVerifiedUser(res.user);
      setMode("kyc_verified");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (mode === "kyc_verified" && verifiedUser) {
    return (
      <div style={{ maxWidth: 640, margin: "24px auto" }}>
        <div className="stepper">
          <div className="step-item done"><span className="step-circle">✓</span> Account & KYC</div>
          <div className="step-item active"><span className="step-circle">2</span> Choose Plan</div>
          <div className="step-item"><span className="step-circle">3</span> Buy</div>
        </div>
        <div className="card" style={{ textAlign: "center", padding: 36 }}>
          <KycVerified style={{ width: "100%", maxWidth: 300, display: "block", margin: "-10px auto 2px" }} />
          <h2 style={{ margin: "0 0 6px", color: "var(--navy)" }}>KYC Verified</h2>
          <p style={{ color: "var(--muted)", margin: "0 0 22px" }}>
            Your identity has been encrypted and verified on SecureShield.
          </p>

          <div style={{ background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24, textAlign: "left" }}>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Name</div>
              <div style={{ fontWeight: 700 }}>{verifiedUser.full_name}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Masked PAN</div>
              <div style={{ fontWeight: 700, fontFamily: "monospace" }}>{verifiedUser.pan_masked}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>KYC Status</div>
              <span className="badge badge-green">Verified</span>
            </div>
          </div>

          <button
            className="btn btn-primary"
            style={{ padding: "12px 26px" }}
            onClick={() => {
              onAuthSuccess(verifiedUser);
              onContinueToPlans();
            }}
          >
            Continue to Choose Plan →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 960, margin: "0 auto" }}>
      <div className="stepper">
        <div className="step-item active"><span className="step-circle">1</span> Account & KYC</div>
        <div className="step-item"><span className="step-circle">2</span> Choose Plan</div>
        <div className="step-item"><span className="step-circle">3</span> Buy</div>
      </div>

      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 20 }}>
        <button className={`btn ${mode === "login" ? "btn-primary" : "btn-ghost"}`} onClick={() => { setMode("login"); setError(""); }}>
          <LogIn size={16} /> Sign In (Existing / Demo)
        </button>
        <button className={`btn ${mode === "register" ? "btn-primary" : "btn-ghost"}`} onClick={() => { setMode("register"); setError(""); }}>
          <UserPlus size={16} /> Create Account & KYC
        </button>
      </div>

      {mode === "login" ? (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <form className="card" onSubmit={handleLogin}>
            <RegisterDesk style={{ width: "100%", maxWidth: 230, display: "block", margin: "-14px auto -4px" }} />
            <h2 style={{ margin: "0 0 6px", color: "var(--navy)" }}>Sign In to SecureShield</h2>
            <p style={{ margin: "0 0 18px", fontSize: 13.5, color: "var(--muted)" }}>
              Sign in with your registered email or mobile number.
            </p>
            <div style={{ marginBottom: 14 }}>
              <label className="label">Email or Mobile</label>
              <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label className="label">Password</label>
              <input className="input" type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
            </div>
            {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 12px", borderRadius: 10, fontSize: 13, marginBottom: 14 }}>{error}</div>}
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: "100%", marginTop: 10 }}
              disabled={loading || !isFirebaseConfigured()}
              title={isFirebaseConfigured() ? "Sign in with Google via Firebase Auth" : "Configure Firebase keys in Admin Settings or .env to enable Google Sign-In"}
              onClick={async () => {
                setError("");
                setLoading(true);
                try {
                  const idToken = await firebaseSignInWithGoogle();
                  const res = await apiFetch("/api/auth/firebase", {
                    method: "POST",
                    body: JSON.stringify({ id_token: idToken, portal: "customer" }),
                  });
                  setToken(res.access_token);
                  onAuthSuccess(res.user);
                } catch (err) {
                  setError(err.message);
                } finally {
                  setLoading(false);
                }
              }}
            >
              <Flame size={15} color="#ea580c" /> Continue with Google (Firebase)
            </button>
          </form>

          <div className="card">
            <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>One-Click Synthetic Demo Accounts</h3>
            <p style={{ margin: "0 0 14px", fontSize: 12.5, color: "var(--muted)" }}>
              Password for all demo accounts is <code>Demo@1234</code>. Click any role to switch context immediately:
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-outline"
                  style={{ justifyContent: "space-between", padding: "9px 14px" }}
                  onClick={() => handleQuickDemo(acc.email)}
                  disabled={loading}
                >
                  <span style={{ fontSize: 13 }}>{acc.label}</span>
                  <span className="badge badge-blue">{acc.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <form className="card" onSubmit={handleRegister}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: 0 }}>Create Your Account & KYC</h2>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--muted)" }}>
                PAN is stored encrypted at rest and displayed masked (e.g., <code>ABCDE****F</code>).
              </p>
            </div>
            <span className="badge badge-blue"><Lock size={12} /> Encrypted KYC</span>
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            <div>
              <label className="label">Full Name (as on PAN) *</label>
              <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Neha Kulkarni" required />
            </div>
            <div>
              <label className="label">Date of Birth (Min age 18) *</label>
              <input className="input" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} required />
            </div>
            <div>
              <label className="label">Mobile Number & Simulated OTP *</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input className="input" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} required />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setOtpVerifiedBadge(true)}>
                  {otpVerifiedBadge ? "OTP Verified ✓" : "Verify OTP"}
                </button>
              </div>
            </div>
            <div>
              <label className="label">Email Address *</label>
              <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" required />
            </div>
            <div>
              <label className="label">PAN (10 characters) *</label>
              <input className="input" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} placeholder="ABCDE1234F" maxLength={10} required />
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">PIN Code *</label>
                <input className="input" value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} maxLength={6} required />
              </div>
              <div>
                <label className="label">City *</label>
                <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
              </div>
            </div>
            <div>
              <label className="label">Password *</label>
              <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 8 chars, upper, lower, digit" required />
            </div>
            <div>
              <label className="label">Confirm Password *</label>
              <input className="input" type="password" value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} required />
            </div>
          </div>

          <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={form.terms_accepted} onChange={(e) => setForm({ ...form, terms_accepted: e.target.checked })} />
              I agree to the SecureShield Terms & Privacy Policy (required)
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={form.kyc_consent} onChange={(e) => setForm({ ...form, kyc_consent: e.target.checked })} />
              I consent to encrypted KYC verification using my PAN (required)
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={form.renewal_reminders_opt_in} onChange={(e) => setForm({ ...form, renewal_reminders_opt_in: e.target.checked })} />
              Send me policy renewal reminders (optional)
            </label>
          </div>

          {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginTop: 14 }}>{error}</div>}

          <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <ShieldCheck size={17} /> {loading ? "Verifying KYC..." : "Complete KYC & Continue"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
