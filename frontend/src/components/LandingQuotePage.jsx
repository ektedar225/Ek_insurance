import { useState } from "react";
import { ShieldCheck, Clock, Building2, BadgePercent, ArrowRight, Bot, Users } from "lucide-react";
import { HeroFamily, QuoteShieldFamily } from "./Illustrations";

export default function LandingQuotePage({ quoteParams, setQuoteParams, onGetQuotes, onOpenAiHub }) {
  const [selectedRoles, setSelectedRoles] = useState({
    self: true,
    spouse: quoteParams.members.some((m) => m.relationship === "spouse"),
    child1: quoteParams.members.filter((m) => m.relationship === "child").length >= 1,
    child2: quoteParams.members.filter((m) => m.relationship === "child").length >= 2,
  });

  const [ages, setAges] = useState({
    self: quoteParams.members.find((m) => m.relationship === "self")?.age ?? 35,
    spouse: quoteParams.members.find((m) => m.relationship === "spouse")?.age ?? 33,
    child1: quoteParams.members.filter((m) => m.relationship === "child")[0]?.age ?? 6,
    child2: quoteParams.members.filter((m) => m.relationship === "child")[1]?.age ?? 3,
  });

  const [pinCode, setPinCode] = useState(quoteParams.pinCode || "411013");
  const [mobile, setMobile] = useState(quoteParams.mobile || "9876543210");
  const [coverAmount, setCoverAmount] = useState(quoteParams.coverAmount || 1000000);
  const [error, setError] = useState("");

  const toggleRole = (key) => {
    if (key === "self") return;
    setSelectedRoles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      setError("Please enter a valid 6-digit PIN code.");
      return;
    }
    const members = [];
    if (selectedRoles.self) members.push({ relationship: "self", age: Number(ages.self) || 35 });
    if (selectedRoles.spouse) members.push({ relationship: "spouse", age: Number(ages.spouse) || 33 });
    if (selectedRoles.child1) members.push({ relationship: "child", age: Number(ages.child1) || 6 });
    if (selectedRoles.child2) members.push({ relationship: "child", age: Number(ages.child2) || 3 });

    setError("");
    setQuoteParams({ members, pinCode: pinCode.trim(), mobile: mobile.trim(), coverAmount: Number(coverAmount) });
    onGetQuotes({ members, pinCode: pinCode.trim(), mobile: mobile.trim(), coverAmount: Number(coverAmount) });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="hero-banner">
        <div>
          <span className="hero-eyebrow">
            <ShieldCheck size={14} /> Transparent premiums · Grounded AI
          </span>
          <h1 className="hero-title">
            Secure Health Cover
            <br />
            from just <span className="accent">₹15 Per Day!*</span>
          </h1>
          <p className="hero-sub">
            Compare plans from several insurers side by side, see exactly how your premium is
            calculated, finish KYC online and track every claim in one place.
          </p>

          <div className="trust-grid">
            <div className="trust-pill">
              <span className="trust-ico" style={{ background: "#e7f0ff", color: "#1a64db" }}>
                <Clock size={19} />
              </span>
              <div>
                <div className="trust-title">24x7 customer support</div>
                <div className="trust-sub">Help at every step of the journey</div>
              </div>
            </div>
            <div className="trust-pill">
              <span className="trust-ico" style={{ background: "#d9f7ea", color: "#047857" }}>
                <BadgePercent size={19} />
              </span>
              <div>
                <div className="trust-title">5% online discount</div>
                <div className="trust-sub">Plus a 30-day free-look period</div>
              </div>
            </div>
            <div className="trust-pill">
              <span className="trust-ico" style={{ background: "#c7f0ef", color: "#0e7490" }}>
                <ShieldCheck size={19} />
              </span>
              <div>
                <div className="trust-title">Instant premium estimate</div>
                <div className="trust-sub">Every factor shown, from the rating engine</div>
              </div>
            </div>
            <div className="trust-pill">
              <span className="trust-ico" style={{ background: "#fff2d9", color: "#b45309" }}>
                <Building2 size={19} />
              </span>
              <div>
                <div className="trust-title">11,500+ cashless hospitals</div>
                <div className="trust-sub">96% sample claim settlement ratio*</div>
              </div>
            </div>
            <div className="trust-pill clickable" onClick={onOpenAiHub} style={{ gridColumn: "1 / -1" }}>
              <span className="trust-ico" style={{ background: "#ede9fe", color: "#7c3aed" }}>
                <Bot size={19} />
              </span>
              <div>
                <div className="trust-title">Ask the SecureShield AI plan advisor</div>
                <div className="trust-sub" style={{ color: "var(--primary)", fontWeight: 600 }}>
                  Describe your family and budget in plain language →
                </div>
              </div>
            </div>
          </div>

          <HeroFamily className="hero-art" />

          <div className="hero-note">
            *Illustrative starting rate. All insurers, plans, premiums and ratios on SecureShield are
            synthetic data created for this hackathon demonstration.
          </div>
        </div>

        {/* Quick Quote Widget */}
        <form className="hero-quote-card" onSubmit={handleSubmit}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 21, color: "var(--navy)", letterSpacing: "-0.02em" }}>Get a Quick Quote</h2>
              <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--muted)" }}>
                Tell us a few details to find the right health plans for you.
              </p>
            </div>
            <Users size={22} color="#1a64db" />
          </div>

          <QuoteShieldFamily style={{ width: "100%", maxWidth: 260, display: "block", margin: "-6px auto 2px" }} />

          <label className="label">Who do you want to cover?</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
            {[
              ["self", "Self"],
              ["spouse", "Spouse"],
              ["child1", "Child 1"],
              ["child2", "Child 2"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleRole(key)}
                className={`chip ${selectedRoles[key] ? "on" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid-2" style={{ gap: 10, marginBottom: 14 }}>
            {selectedRoles.self && (
              <div>
                <label className="label">Self Age (yrs)</label>
                <input className="input" type="number" min="18" max="65" value={ages.self} onChange={(e) => setAges({ ...ages, self: e.target.value })} />
              </div>
            )}
            {selectedRoles.spouse && (
              <div>
                <label className="label">Spouse Age (yrs)</label>
                <input className="input" type="number" min="18" max="65" value={ages.spouse} onChange={(e) => setAges({ ...ages, spouse: e.target.value })} />
              </div>
            )}
            {selectedRoles.child1 && (
              <div>
                <label className="label">Child 1 Age (yrs)</label>
                <input className="input" type="number" min="0" max="25" value={ages.child1} onChange={(e) => setAges({ ...ages, child1: e.target.value })} />
              </div>
            )}
            {selectedRoles.child2 && (
              <div>
                <label className="label">Child 2 Age (yrs)</label>
                <input className="input" type="number" min="0" max="25" value={ages.child2} onChange={(e) => setAges({ ...ages, child2: e.target.value })} />
              </div>
            )}
          </div>

          <div className="grid-2" style={{ gap: 10, marginBottom: 14 }}>
            <div>
              <label className="label">PIN Code</label>
              <input className="input" value={pinCode} onChange={(e) => setPinCode(e.target.value)} placeholder="411013" maxLength={6} />
            </div>
            <div>
              <label className="label">Mobile Number</label>
              <input className="input" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="9876543210" maxLength={13} />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="label">Cover Amount (Sum Insured)</label>
            <div style={{ display: "flex", gap: 8 }}>
              {[
                [500000, "₹5 Lakh"],
                [1000000, "₹10 Lakh"],
                [2000000, "₹20 Lakh"],
              ].map(([amt, text]) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCoverAmount(amt)}
                  className={`chip ${Number(coverAmount) === amt ? "on" : ""}`}
                  style={{ flex: 1 }}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="badge badge-red" style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 8 }}>{error}</div>}

          <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "12px 18px", fontSize: 15 }}>
            Get Quotes & Compare Plans <ArrowRight size={17} />
          </button>
        </form>
      </div>
    </div>
  );
}
