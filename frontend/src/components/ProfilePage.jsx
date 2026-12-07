import { useEffect, useState } from "react";
import { UserRound, ShieldCheck, BadgeCheck, MapPin, Mail, Phone, CalendarDays } from "lucide-react";
import { apiFetch } from "../utils/api";

function ageFromDob(dob) {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a -= 1;
  return a;
}

const ROLE_LABEL = {
  customer: "Customer",
  claims_officer: "Claims officer",
  senior_claims_manager: "Senior claims manager",
  underwriter: "Underwriter",
  admin: "Administrator",
};

function Row({ icon, label, value, hint }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid #eef2f7" }}>
      <div style={{ color: "#5b677a", marginTop: 2, flexShrink: 0 }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, color: "#5b677a" }}>{label}</div>
        <div style={{ fontWeight: 600, fontSize: 14.5, wordBreak: "break-word" }}>{value ?? "—"}</div>
        {hint && <div style={{ fontSize: 11.5, color: "#8a94a6", marginTop: 2 }}>{hint}</div>}
      </div>
    </div>
  );
}

export default function ProfilePage({ user }) {
  const [profile, setProfile] = useState(user || null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    apiFetch("/api/auth/me")
      .then((d) => { if (alive) setProfile(d); })
      .catch((e) => { if (alive) setErr(e.message || "Could not load your profile."); });
    return () => { alive = false; };
  }, []);

  if (!profile) {
    return <div className="card">{err || "Loading your profile…"}</div>;
  }

  const age = ageFromDob(profile.dob);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>My Profile</h2>

      {err && (
        <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: 10, borderRadius: 10, fontSize: 13 }}>
          {err} Showing the details from your current session.
        </div>
      )}

      <div className="card" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <div
          style={{
            width: 56, height: 56, borderRadius: "50%", background: "#e8f0fe",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}
        >
          <UserRound size={26} color="#2261e2" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 19, fontWeight: 800 }}>{profile.full_name}</div>
          <div style={{ fontSize: 13, color: "#5b677a" }}>{ROLE_LABEL[profile.role] || profile.role}</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
          {profile.kyc_status && (
            <span className={`badge ${profile.kyc_status === "Verified" ? "badge-green" : "badge-amber"}`}>
              KYC {profile.kyc_status}
            </span>
          )}
          {profile.otp_verified && <span className="badge badge-green">Mobile OTP verified</span>}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: 15 }}>Account details</h3>
        <Row icon={<Mail size={16} />} label="Email" value={profile.email} />
        <Row icon={<Phone size={16} />} label="Mobile" value={profile.mobile} />
        <Row
          icon={<CalendarDays size={16} />}
          label="Date of birth"
          value={profile.dob ? `${profile.dob}${age != null ? ` (age ${age})` : ""}` : null}
        />
        <Row
          icon={<MapPin size={16} />}
          label="Location"
          value={[profile.city, profile.pin_code].filter(Boolean).join(" · ") || null}
        />
        <Row
          icon={<BadgeCheck size={16} />}
          label="PAN"
          value={profile.pan_masked}
          hint="Stored encrypted. Only the masked value is ever shown or sent to an AI service."
        />
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", paddingTop: 12, fontSize: 12, color: "#5b677a" }}>
          <ShieldCheck size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            To correct your name, date of birth or PAN, contact support — these are KYC fields and cannot be
            self-edited once verified.
          </span>
        </div>
      </div>
    </div>
  );
}
