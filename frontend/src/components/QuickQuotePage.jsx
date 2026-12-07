import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { QuoteShieldFamily } from "./Illustrations";

export default function QuickQuotePage({ quoteParams, setQuoteParams, onGetQuotes }) {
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
    const nextParams = { ...quoteParams, members, pinCode: pinCode.trim(), coverAmount: Number(coverAmount) };
    setQuoteParams(nextParams);
    onGetQuotes(nextParams);
  };

  return (
    <div style={{ maxWidth: 980, margin: "28px auto" }}>
      <div style={{ textAlign: "center", marginBottom: 28 }}>
        <h1 style={{ margin: "0 0 6px", fontSize: 30, fontWeight: 800, color: "#0f2544" }}>Get a Quick Quote</h1>
        <p style={{ margin: 0, fontSize: 14.5, color: "#4b5e7a" }}>
          Tell us a few details to find the right health plans for you.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "0.85fr 1.15fr",
          gap: 32,
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center" }}>
          <QuoteShieldFamily style={{ width: "100%", maxWidth: 320 }} />
        </div>

        <form className="card" onSubmit={handleSubmit} style={{ padding: "26px 28px" }}>
          <div style={{ marginBottom: 18 }}>
            <label className="label" style={{ fontSize: 13.5, color: "#0f2544", marginBottom: 10 }}>
              Who do you want to cover?
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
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
                  style={{
                    padding: "9px 22px",
                    borderRadius: 999,
                    border: selectedRoles[key] ? "1.5px solid #2261e2" : "1.5px solid #d5e1f2",
                    background: selectedRoles[key] ? "#edf4ff" : "#ffffff",
                    color: selectedRoles[key] ? "#1748b8" : "#334155",
                    fontWeight: 650,
                    fontSize: 13.5,
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
            <div>
              <label className="label" style={{ color: "#0f2544" }}>Ages</label>
              <div style={{ display: "flex", gap: 8 }}>
                {selectedRoles.self && (
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>Self</div>
                    <input
                      className="input"
                      type="number"
                      min="18"
                      max="65"
                      title="Self Age"
                      value={ages.self}
                      onChange={(e) => setAges({ ...ages, self: e.target.value })}
                    />
                  </div>
                )}
                {selectedRoles.spouse && (
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>Spouse</div>
                    <input
                      className="input"
                      type="number"
                      min="18"
                      max="65"
                      title="Spouse Age"
                      value={ages.spouse}
                      onChange={(e) => setAges({ ...ages, spouse: e.target.value })}
                    />
                  </div>
                )}
                {selectedRoles.child1 && (
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>Child 1</div>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      max="25"
                      title="Child 1 Age"
                      value={ages.child1}
                      onChange={(e) => setAges({ ...ages, child1: e.target.value })}
                    />
                  </div>
                )}
                {selectedRoles.child2 && (
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>Child 2</div>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      max="25"
                      title="Child 2 Age"
                      value={ages.child2}
                      onChange={(e) => setAges({ ...ages, child2: e.target.value })}
                    />
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="label" style={{ color: "#0f2544" }}>PIN Code</label>
              <div style={{ fontSize: 11, color: "transparent", marginBottom: 3 }}>&nbsp;</div>
              <input
                className="input"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="411013"
                maxLength={6}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, alignItems: "end" }}>
            <div>
              <label className="label" style={{ color: "#0f2544" }}>Cover Amount</label>
              <select
                className="select"
                value={coverAmount}
                onChange={(e) => setCoverAmount(Number(e.target.value))}
              >
                <option value={500000}>₹5 Lakh</option>
                <option value={1000000}>₹10 Lakh</option>
                <option value={2000000}>₹20 Lakh</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", padding: "11px 18px", fontSize: 15 }}
            >
              Get Quotes <ArrowRight size={17} />
            </button>
          </div>

          {error && (
            <div className="badge badge-red" style={{ marginTop: 12, padding: "8px 12px", borderRadius: 8 }}>
              {error}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
