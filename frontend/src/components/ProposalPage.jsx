import { useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, ArrowRight } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";

export default function ProposalPage({
  selectedPlan,
  quoteParams,
  selectedAddons,
  savedQuote,
  user,
  onNeedAuth,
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
      <div className="card" style={{ textAlign: "center", padding: 36 }}>
        <h3>Sign in or Complete KYC to Submit Proposal</h3>
        <p style={{ color: "var(--muted)" }}>Your selected plan and quote breakdown are preserved.</p>
        <button className="btn btn-primary" onClick={onNeedAuth}>Sign In / Create Account with KYC</button>
      </div>
    );
  }

  const updateMember = (idx, patch) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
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
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="stepper">
        <div className="step-item done"><span className="step-circle">✓</span> Account & KYC</div>
        <div className="step-item done"><span className="step-circle">✓</span> Choose Plan</div>
        <div className="step-item active"><span className="step-circle">3</span> Proposal & Payment</div>
      </div>

      <form className="card" onSubmit={handleSubmit}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0, color: "var(--navy)" }}>Health Declaration & Proposal</h2>
            <p style={{ margin: "2px 0 0", fontSize: 13.5, color: "var(--muted)" }}>
              Plan: <strong>{selectedPlan?.name}</strong> • Cover: <strong>{formatCoverLabel(quoteParams.coverAmount)}</strong> • KYC:{" "}
              <span className="badge badge-green">Verified ({user.pan_masked || "PAN Masked"})</span>
            </p>
          </div>
        </div>

        <h3 style={{ fontSize: 15, marginBottom: 10 }}>1. Insured Members & Health Declaration (Last 5 Years)</h3>
        <div style={{ overflowX: "auto", marginBottom: 18 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Member Name</th>
                <th>Relationship</th>
                <th>Age</th>
                <th>Existing Condition?</th>
                <th>Condition & Since When</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m, idx) => (
                <tr key={idx}>
                  <td>
                    <input className="input" value={m.name} onChange={(e) => updateMember(idx, { name: e.target.value })} required />
                  </td>
                  <td>
                    <select className="select" value={m.relationship} onChange={(e) => updateMember(idx, { relationship: e.target.value })}>
                      <option value="self">Self</option>
                      <option value="spouse">Spouse</option>
                      <option value="child">Child</option>
                    </select>
                  </td>
                  <td style={{ width: 90 }}>
                    <input className="input" type="number" min="0" max="110" value={m.age} onChange={(e) => updateMember(idx, { age: e.target.value })} required />
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 12 }}>
                      <label><input type="radio" checked={!m.has_condition} onChange={() => updateMember(idx, { has_condition: false, condition_details: "", condition_since: "" })} /> No</label>
                      <label><input type="radio" checked={m.has_condition} onChange={() => updateMember(idx, { has_condition: true })} /> Yes</label>
                    </div>
                  </td>
                  <td>
                    {m.has_condition ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <input className="input" placeholder="e.g. Hypertension / Heart disease" value={m.condition_details} onChange={(e) => updateMember(idx, { condition_details: e.target.value })} />
                        <input className="input" style={{ width: 95 }} placeholder="2023" value={m.condition_since} onChange={(e) => updateMember(idx, { condition_since: e.target.value })} />
                      </div>
                    ) : (
                      <span style={{ color: "var(--muted)" }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ fontSize: 15, marginBottom: 10 }}>2. Nominee & Communication Address</h3>
        <div className="grid-3" style={{ marginBottom: 14 }}>
          <div>
            <label className="label">Nominee Full Name</label>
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
        <div style={{ marginBottom: 16 }}>
          <label className="label">Communication Address</label>
          <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} required />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, marginBottom: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={truthDeclared} onChange={(e) => setTruthDeclared(e.target.checked)} />
            I declare that all member details and health declarations are true and complete.
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={wordingAck} onChange={(e) => setWordingAck(e.target.checked)} />
            I have read and understood the policy wording, exclusions, and waiting periods.
          </label>
        </div>

        {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 14px", borderRadius: 10, marginBottom: 14 }}>{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? "Evaluating Underwriting Rules..." : "Run Underwriting & Review Proposal"}
        </button>
      </form>

      {result && (
        <div
          className="card"
          style={{
            borderWidth: 2,
            borderColor:
              result.status === "Accepted" ? "var(--emerald)" : result.status === "Referred" ? "var(--amber)" : "var(--red)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {result.status === "Accepted" && <CheckCircle2 size={24} color="#10b981" />}
              {result.status === "Referred" && <AlertTriangle size={24} color="#d97706" />}
              {result.status === "Declined" && <ShieldAlert size={24} color="#dc2626" />}
              <div>
                <h3 style={{ margin: 0 }}>Underwriting Result: {result.status}</h3>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>Proposal {result.proposal_no}</div>
              </div>
            </div>
            <span className={`badge ${result.status === "Accepted" ? "badge-green" : result.status === "Referred" ? "badge-amber" : "badge-red"}`}>
              {result.status}
            </span>
          </div>

          <p style={{ margin: "0 0 14px", fontSize: 14 }}>{result.underwriting_reason}</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
            {(result.underwriting_checks || []).map((chk, idx) => (
              <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "8px 12px", borderRadius: 8, fontSize: 13 }}>
                <span><strong>{chk.label}:</strong> {chk.detail}</span>
                <span className={`badge ${chk.status === "Accepted" ? "badge-green" : chk.status === "Referred" ? "badge-amber" : "badge-red"}`}>{chk.status}</span>
              </div>
            ))}
          </div>

          {result.status === "Accepted" ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Payable: {formatINR(result.total_payable)}</div>
              <button className="btn btn-primary" onClick={() => onProposalAccepted(result)}>
                Go to Payment <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "var(--red)", fontWeight: 600 }}>
              Payment is disabled because this proposal is {result.status}. {result.status === "Referred" ? "An SecureShield Underwriter must review it in the Staff Console." : ""}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
