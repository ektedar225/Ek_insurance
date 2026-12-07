import { useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, ShieldAlert, ArrowRight } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";

export default function ProposalPage({
  selectedPlan,
  quoteParams,
  selectedAddons,
  savedQuote,
  user,
  onNeedAuth,
  onOpenAi,
  onProposalAccepted,
}) {
  const defaultMembers = quoteParams.members.map((m, idx) => {
    const defaultName =
      m.relationship === "self"
        ? user?.full_name || "Neha Kulkarni"
        : m.relationship === "spouse"
          ? "Aditya Kulkarni"
          : idx === 2
            ? "Aarav Kulkarni"
            : "Child Member";
    return {
      name: defaultName,
      age: m.age,
      relationship: m.relationship,
      has_condition: m.relationship === "spouse",
      condition_details: m.relationship === "spouse" ? "Hypertension" : "",
      condition_since: m.relationship === "spouse" ? "2023" : "",
    };
  });

  const [subStep, setSubStep] = useState(2); // 1=Member, 2=Health Declaration, 3=Nominee, 4=Review
  const [members, setMembers] = useState(defaultMembers);
  const [nomineeName, setNomineeName] = useState("Aditya Kulkarni");
  const [nomineeRel, setNomineeRel] = useState("Spouse");
  const [nomineeShare, setNomineeShare] = useState(100);
  const [address, setAddress] = useState("Kothrud, Pune 411013");
  const [truthDeclared, setTruthDeclared] = useState(true);
  const [wordingAck, setWordingAck] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!user) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 36, maxWidth: 640, margin: "24px auto" }}>
        <h3>Sign in or Complete KYC to Submit Proposal</h3>
        <p style={{ color: "var(--muted)" }}>Your selected plan and quote breakdown are preserved.</p>
        <button className="btn btn-primary" onClick={onNeedAuth}>Sign In / Create Account with KYC</button>
      </div>
    );
  }

  const updateMember = (idx, patch) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const evaluateProposal = async () => {
    setError("");
    setLoading(true);
    try {
      const prop = await apiFetch("/api/proposals", {
        method: "POST",
        body: JSON.stringify({
          quote_id: savedQuote?.quote_id || null,
          plan_id: selectedPlan.id,
          sum_insured: quoteParams.coverAmount,
          addons: selectedAddons,
          members: members.map((m) => ({ ...m, age: Number(m.age) })),
          nominee_name: nomineeName,
          nominee_relationship: nomineeRel,
          nominee_share: Number(nomineeShare),
          address,
          truth_declared: truthDeclared,
          wording_acknowledged: wordingAck,
        }),
      });
      setResult(prop);
      return prop;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handlePrimaryAction = async (e) => {
    e.preventDefault();
    if (subStep < 4) {
      if (subStep === 2) await evaluateProposal();
      setSubStep(subStep + 1);
      return;
    }
    const prop = result || (await evaluateProposal());
    if (prop && prop.status === "Accepted") {
      onProposalAccepted(prop);
    }
  };

  const topStep = subStep >= 4 ? 2 : 1;

  return (
    <div style={{ maxWidth: 1040, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Screen 7 Header + 3-Step Stepper */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0f2544" }}>
            Health Declaration & Proposal
          </h1>
          <p style={{ margin: "3px 0 0", fontSize: 13, color: "#5b677a" }}>
            {selectedPlan?.name} • {formatCoverLabel(quoteParams.coverAmount)} • KYC Verified ({user.pan_masked || "ABCDE****F"})
          </p>
        </div>

        <div className="stepper" style={{ marginBottom: 0 }}>
          <div className={`step-item ${topStep === 1 ? "active" : "done"}`}><span className="step-circle">{topStep > 1 ? "✓" : "1"}</span> Proposal</div>
          <span style={{ color: "#cbd5e1" }}>───</span>
          <div className={`step-item ${topStep === 2 ? "active" : ""}`}><span className="step-circle">2</span> Review</div>
          <span style={{ color: "#cbd5e1" }}>───</span>
          <div className="step-item"><span className="step-circle">3</span> Payment</div>
        </div>
      </div>

      {/* Left Sub-Stepper Sidebar + Main Card */}
      <div style={{ display: "grid", gridTemplateColumns: "235px 1fr", gap: 20, alignItems: "start" }}>
        <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
          {[
            [1, "Member Details"],
            [2, "Health Declaration"],
            [3, "Nominee & Address"],
            [4, "Review & Confirm"],
          ].map(([num, label]) => (
            <button
              key={num}
              type="button"
              onClick={() => setSubStep(num)}
              style={{
                border: "none",
                borderRadius: 10,
                padding: "10px 12px",
                textAlign: "left",
                fontWeight: subStep === num ? 700 : 500,
                fontSize: 13.5,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 9,
                background: subStep === num ? "#e7f0ff" : "transparent",
                color: subStep === num ? "#1748b8" : "#4b5e7a",
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: subStep === num ? "#2261e2" : "#e2e8f0",
                  color: subStep === num ? "#ffffff" : "#475569",
                }}
              >
                {num}
              </span>
              {label}
            </button>
          ))}

          <div style={{ borderTop: "1px solid #edf2fa", margin: "4px 0" }} />

          <button
            type="button"
            onClick={onOpenAi}
            style={{
              border: "none",
              borderRadius: 10,
              padding: "10px 12px",
              textAlign: "left",
              fontWeight: 600,
              fontSize: 13,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "#f8fafc",
              color: "#1e4b99",
            }}
          >
            <Bot size={16} /> Ask Ek Insurance (AI)
          </button>
        </div>

        {/* Right Main Form Card */}
        <form className="card" onSubmit={handlePrimaryAction} style={{ padding: "24px 26px" }}>
          {subStep === 1 && (
            <>
              <h2 style={{ margin: "0 0 4px", fontSize: 20, color: "#0f2544" }}>Member Details</h2>
              <p style={{ margin: "0 0 16px", fontSize: 13.5, color: "#5b677a" }}>
                Confirm names, relationships and ages of every insured member.
              </p>
              <table className="table">
                <thead>
                  <tr><th>Name</th><th>Relationship</th><th>Age</th></tr>
                </thead>
                <tbody>
                  {members.map((m, idx) => (
                    <tr key={idx}>
                      <td><input className="input" value={m.name} onChange={(e) => updateMember(idx, { name: e.target.value })} required /></td>
                      <td>
                        <select className="select" value={m.relationship} onChange={(e) => updateMember(idx, { relationship: e.target.value })}>
                          <option value="self">Self</option>
                          <option value="spouse">Spouse</option>
                          <option value="child">Child</option>
                        </select>
                      </td>
                      <td style={{ width: 95 }}><input className="input" type="number" min="0" max="110" value={m.age} onChange={(e) => updateMember(idx, { age: e.target.value })} required /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {subStep === 2 && (
            <>
              <h2 style={{ margin: "0 0 4px", fontSize: 20, color: "#0f2544" }}>Health Declaration</h2>
              <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "#5b677a" }}>
                Have you been diagnosed with any of the following in the last 5 years?
              </p>
              <div style={{ overflowX: "auto", marginBottom: 14 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Existing Condition?</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m, idx) => (
                      <tr key={idx}>
                        <td><strong>{m.name} ({m.age})</strong></td>
                        <td>
                          <div style={{ display: "flex", gap: 14 }}>
                            <label style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                              <input type="radio" checked={!m.has_condition} onChange={() => updateMember(idx, { has_condition: false, condition_details: "", condition_since: "" })} /> No
                            </label>
                            <label style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                              <input type="radio" checked={m.has_condition} onChange={() => updateMember(idx, { has_condition: true })} /> Yes
                            </label>
                          </div>
                        </td>
                        <td>
                          {m.has_condition ? (
                            <div style={{ display: "flex", gap: 6 }}>
                              <input className="input" placeholder="Hypertension / Heart disease" value={m.condition_details} onChange={(e) => updateMember(idx, { condition_details: e.target.value })} />
                              <input className="input" style={{ width: 90 }} placeholder="2023" value={m.condition_since} onChange={(e) => updateMember(idx, { condition_since: e.target.value })} />
                            </div>
                          ) : (
                            <span style={{ color: "#94a3b8" }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!result && (
                <div style={{ marginBottom: 12 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={evaluateProposal} disabled={loading}>
                    {loading ? "Checking Rules..." : "Check Underwriting Eligibility"}
                  </button>
                </div>
              )}
            </>
          )}

          {subStep === 3 && (
            <>
              <h2 style={{ margin: "0 0 4px", fontSize: 20, color: "#0f2544" }}>Nominee & Address</h2>
              <p style={{ margin: "0 0 16px", fontSize: 13.5, color: "#5b677a" }}>
                Provide nominee details and communication address for policy documents.
              </p>
              <div className="grid-3" style={{ marginBottom: 14 }}>
                <div>
                  <label className="label">Nominee Name</label>
                  <input className="input" value={nomineeName} onChange={(e) => setNomineeName(e.target.value)} required />
                </div>
                <div>
                  <label className="label">Relationship</label>
                  <input className="input" value={nomineeRel} onChange={(e) => setNomineeRel(e.target.value)} required />
                </div>
                <div>
                  <label className="label">Share (%)</label>
                  <input className="input" type="number" min="1" max="100" value={nomineeShare} onChange={(e) => setNomineeShare(e.target.value)} required />
                </div>
              </div>
              <div>
                <label className="label">Communication Address</label>
                <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} required />
              </div>
            </>
          )}

          {subStep === 4 && (
            <>
              <h2 style={{ margin: "0 0 4px", fontSize: 20, color: "#0f2544" }}>Review & Confirm Proposal</h2>
              <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "#5b677a" }}>
                Confirm your declarations before proceeding to sandbox payment.
              </p>
              <div style={{ background: "#f8fafc", padding: 14, borderRadius: 12, fontSize: 13.5, marginBottom: 14 }}>
                <div><strong>Plan:</strong> {selectedPlan?.name} ({formatCoverLabel(quoteParams.coverAmount)})</div>
                <div><strong>Members:</strong> {members.map((m) => `${m.name} (${m.age})`).join(", ")}</div>
                <div><strong>Nominee:</strong> {nomineeName} ({nomineeRel}, {nomineeShare}%)</div>
                <div><strong>Address:</strong> {address}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, marginBottom: 14 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={truthDeclared} onChange={(e) => setTruthDeclared(e.target.checked)} />
                  I declare that all member details and health declarations are true and complete.
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={wordingAck} onChange={(e) => setWordingAck(e.target.checked)} />
                  I have read the policy wording, including exclusions and waiting periods.
                </label>
              </div>
            </>
          )}

          {/* Underwriting Result Banner matching Screen 7 */}
          {result && (
            <div
              style={{
                background: result.status === "Accepted" ? "#edf9f0" : result.status === "Referred" ? "#fffbeb" : "#fef2f2",
                border: `1px solid ${result.status === "Accepted" ? "#bde7c9" : result.status === "Referred" ? "#fde68a" : "#fecaca"}`,
                borderRadius: 12,
                padding: "12px 14px",
                marginTop: 10,
                marginBottom: 16,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 14, color: "#0f2544" }}>
                {result.status === "Accepted" && <CheckCircle2 size={18} color="#10b981" />}
                {result.status === "Referred" && <AlertTriangle size={18} color="#d97706" />}
                {result.status === "Declined" && <ShieldAlert size={18} color="#dc2626" />}
                Underwriting Result: {result.status}
              </div>
              <div style={{ fontSize: 12.5, color: "#4b5e7a", marginTop: 3 }}>
                {result.underwriting_reason}
              </div>
            </div>
          )}

          {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 14px", borderRadius: 10, marginBottom: 14 }}>{error}</div>}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
            {subStep > 1 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSubStep(subStep - 1)}>
                ← Back
              </button>
            ) : <span />}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || (subStep === 4 && result && result.status !== "Accepted")}
            >
              {loading
                ? "Evaluating..."
                : subStep < 4
                  ? "Continue to Review"
                  : `Go to Payment (${formatINR(result?.total_payable || 0)})`}{" "}
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
