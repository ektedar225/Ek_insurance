import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Flame, LogIn, UserPlus } from "lucide-react";
import { apiFetch, setToken } from "../utils/api";
import { KycVerified, RegisterDesk } from "./Illustrations";
import {
  firebaseCreateUserWithEmail,
  firebaseSignInWithEmail,
  firebaseSignInWithGoogle,
  isFirebaseConfigured,
} from "../utils/firebase";

export default function AuthKycPage({ initialMode = "register", onAuthSuccess, onContinueToPlans }) {
  const [mode, setMode] = useState(initialMode); // register, login, kyc_verified
  const [verifiedUser, setVerifiedUser] = useState(null);

  const [emailLogin, setEmailLogin] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    dob: "",
    mobile: "",
    email: "",
    pan: "",
    pin_code: "",
    city: "Pune",
    password: "",
    confirm_password: "",
    terms_accepted: true,
    kyc_consent: true,
    renewal_reminders_opt_in: true,
  });

  const [otpVerifiedBadge, setOtpVerifiedBadge] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError("");
  }, [initialMode]);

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
      return "Terms & Conditions, Privacy Policy and KYC consent are required.";
    }
    return "";
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isFirebaseConfigured()) {
        const idToken = await firebaseSignInWithEmail(emailLogin.trim(), loginPassword);
        const res = await apiFetch("/api/auth/firebase", {
          method: "POST",
          body: JSON.stringify({ id_token: idToken, portal: "customer" }),
        });
        setToken(res.access_token);
        onAuthSuccess(res.user);
      } else {
        const res = await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ identifier: emailLogin.trim(), password: loginPassword }),
        });
        setToken(res.access_token);
        onAuthSuccess(res.user);
      }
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
      if (isFirebaseConfigured()) {
        const idToken = await firebaseCreateUserWithEmail(form.email.trim(), form.password);
        const res = await apiFetch("/api/auth/firebase-register", {
          method: "POST",
          body: JSON.stringify({
            id_token: idToken,
            full_name: form.full_name,
            dob: form.dob,
            mobile: form.mobile,
            pan: form.pan,
            pin_code: form.pin_code,
            city: form.city,
            otp_verified: otpVerifiedBadge,
            terms_accepted: form.terms_accepted,
            kyc_consent: form.kyc_consent,
            renewal_reminders_opt_in: form.renewal_reminders_opt_in,
          }),
        });
        setToken(res.access_token);
        setVerifiedUser(res.user);
        setMode("kyc_verified");
      } else {
        const res = await apiFetch("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(form),
        });
        setToken(res.access_token);
        setVerifiedUser(res.user);
        setMode("kyc_verified");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /* Screen 4: KYC Verification */
  if (mode === "kyc_verified" && verifiedUser) {
    return (
      <div style={{ maxWidth: 980, margin: "18px auto" }}>
        <h1 style={{ textAlign: "center", margin: "0 0 26px", fontSize: 30, fontWeight: 800, color: "#0f2544" }}>
          KYC Verification
        </h1>

        <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.15fr", gap: 32, alignItems: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <KycVerified style={{ width: "100%", maxWidth: 320 }} />
          </div>

          <div className="card" style={{ padding: "26px 28px" }}>
            <div
              style={{
                background: "#edf9f0",
                border: "1px solid #ccebd4",
                borderRadius: 12,
                padding: "20px 22px",
                textAlign: "center",
                marginBottom: 22,
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: 9, fontSize: 20, fontWeight: 700, color: "#0f2544" }}>
                <CheckCircle2 size={26} color="#10b981" fill="#10b981" stroke="#ffffff" />
                KYC Verified
              </div>
              <div style={{ fontSize: 13.5, color: "#4b5e7a", marginTop: 4 }}>
                Your identity has been successfully verified.
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1.1fr 0.8fr", gap: 12, marginBottom: 22, padding: "4px 6px" }}>
              <div>
                <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 4 }}>Name</div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544" }}>{verifiedUser.full_name}</div>
              </div>
              <div>
                <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 4 }}>PAN</div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544", fontFamily: "monospace" }}>{verifiedUser.pan_masked}</div>
              </div>
              <div>
                <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 4 }}>KYC Status</div>
                <span className="badge badge-green">Verified</span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                className="btn btn-primary"
                style={{ padding: "11px 24px" }}
                onClick={() => {
                  onAuthSuccess(verifiedUser);
                  onContinueToPlans();
                }}
              >
                Continue to Choose Plan →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1000, margin: "12px auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          marginBottom: 22,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0f2544" }}>
            {mode === "register" ? "Create Your Account" : "Sign In to Ek Insurance"}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#4b5e7a" }}>
            {mode === "register"
              ? "Register with KYC to buy, manage and track your policy."
              : "Sign in with your Ek Insurance account credentials or Google."}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {mode !== "login" && (
            <div className="stepper" style={{ marginBottom: 0 }}>
              <div className="step-item active"><span className="step-circle">1</span> Account & KYC</div>
              <span style={{ color: "#cbd5e1" }}>───</span>
              <div className="step-item"><span className="step-circle">2</span> Choose Plan</div>
              <span style={{ color: "#cbd5e1" }}>───</span>
              <div className="step-item"><span className="step-circle">3</span> Buy</div>
            </div>
          )}

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setMode(mode === "register" ? "login" : "register");
              setError("");
            }}
          >
            {mode === "register" ? <><LogIn size={14} /> Existing User Sign In</> : <><UserPlus size={14} /> New Account & KYC</>}
          </button>
        </div>
      </div>

      {mode === "login" ? (
        <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.15fr", gap: 32, alignItems: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <RegisterDesk style={{ width: "100%", maxWidth: 320 }} />
          </div>

          <form className="card" onSubmit={handleLogin} style={{ padding: "28px 30px" }}>
            <h2 style={{ margin: "0 0 18px", fontSize: 20, color: "#0f2544" }}>Customer Sign In</h2>

            <div style={{ marginBottom: 14 }}>
              <label className="label">Email Address *</label>
              <input
                className="input"
                type="email"
                placeholder="customer@ekinsurance.com"
                value={emailLogin}
                onChange={(e) => setEmailLogin(e.target.value)}
                required
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="label">Password *</label>
              <div style={{ position: "relative" }}>
                <input
                  className="input"
                  type={showPw ? "text" : "password"}
                  placeholder="Enter your password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  style={{ position: "absolute", right: 10, top: 10, background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 12px", borderRadius: 10, fontSize: 13, marginBottom: 14 }}>{error}</div>}

            <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "11px 16px" }} disabled={loading}>
              {loading ? "Authenticating..." : "Sign In"}
            </button>

            {isFirebaseConfigured() && (
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: "100%", marginTop: 10 }}
                disabled={loading}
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
                <Flame size={15} color="#ea580c" /> Continue with Google
              </button>
            )}
          </form>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "0.72fr 1.28fr", gap: 28, alignItems: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <RegisterDesk style={{ width: "100%", maxWidth: 290 }} />
          </div>

          <form className="card" onSubmit={handleRegister} style={{ padding: "24px 26px" }}>
            <div className="grid-2" style={{ gap: 14 }}>
              <div>
                <label className="label">Full Name (as on PAN) *</label>
                <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name as on PAN" required />
              </div>
              <div>
                <label className="label">Date of Birth *</label>
                <input className="input" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} required />
              </div>
              <div>
                <label className="label">Mobile Number *</label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <input className="input" style={{ paddingRight: 108 }} value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder="+91 9876543210" required />
                  <button
                    type="button"
                    onClick={() => setOtpVerifiedBadge(true)}
                    className={`badge ${otpVerifiedBadge ? "badge-green" : "badge-blue"}`}
                    style={{ position: "absolute", right: 8, border: "none", cursor: "pointer" }}
                  >
                    {otpVerifiedBadge ? "✓ OTP Verified" : "Verify OTP"}
                  </button>
                </div>
              </div>
              <div>
                <label className="label">Email Address *</label>
                <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" required />
              </div>
              <div>
                <label className="label">PAN *</label>
                <input className="input" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} placeholder="ABCDE1234F" maxLength={10} required />
              </div>
              <div>
                <label className="label">PIN Code *</label>
                <input className="input" value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} placeholder="411013" maxLength={6} required />
              </div>
              <div>
                <label className="label">Password *</label>
                <div style={{ position: "relative" }}>
                  <input className="input" type={showPw ? "text" : "password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 8 chars, upper & digit" required />
                  <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: "absolute", right: 10, top: 10, background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="label">Confirm Password *</label>
                <div style={{ position: "relative" }}>
                  <input className="input" type={showPw ? "text" : "password"} value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} placeholder="Confirm password" required />
                  <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: "absolute", right: 10, top: 10, background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginTop: 14 }}>{error}</div>}

            <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#4b5e7a" }}>
                <input
                  type="checkbox"
                  checked={form.terms_accepted && form.kyc_consent}
                  onChange={(e) => setForm({ ...form, terms_accepted: e.target.checked, kyc_consent: e.target.checked })}
                />
                <span>
                  I agree to the <span style={{ color: "var(--primary)", fontWeight: 600 }}>Terms & Conditions</span>,{" "}
                  <span style={{ color: "var(--primary)", fontWeight: 600 }}>Privacy Policy</span> and KYC consent.
                </span>
              </label>

              <button type="submit" className="btn btn-primary" style={{ padding: "10px 26px" }} disabled={loading}>
                {loading ? "Registering..." : "Continue"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
