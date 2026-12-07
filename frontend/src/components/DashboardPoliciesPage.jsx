import { useEffect, useState } from "react";
import { Calendar, Users, Shield, RefreshCw, FileText, XCircle, Edit3, Bot, CheckCircle2 } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { PolicyIssued } from "./Illustrations";

export default function DashboardPoliciesPage({ user, onRaiseClaimForPolicy, onAskAboutPolicy }) {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [endorsePol, setEndorsePol] = useState(null);
  const [endorseForm, setEndorseForm] = useState({ address: "", nominee_name: "", nominee_relationship: "" });

  const loadPolicies = () => {
    setLoading(true);
    apiFetch("/api/policies")
      .then((d) => setPolicies(d.policies || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user) loadPolicies();
  }, [user]);

  const handleCancelFreeLook = async (pol) => {
    setMsg("");
    setErr("");
    try {
      const res = await apiFetch(`/api/policies/${pol.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Customer free-look cancellation" }),
      });
      setMsg(`${pol.policy_no}: ${res.message} Refund: ${formatINR(res.refund_amount)}.`);
      loadPolicies();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleRenew = async (pol) => {
    setMsg("");
    setErr("");
    try {
      const updated = await apiFetch(`/api/policies/${pol.id}/renew`, { method: "POST" });
      setMsg(`Renewed ${updated.policy_no} through ${updated.end_date}, retaining all waiting periods served.`);
      loadPolicies();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleEndorseSave = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/policies/${endorsePol.id}/endorse`, {
        method: "POST",
        body: JSON.stringify(endorseForm),
      });
      setMsg(`Updated nominee/address on ${endorsePol.policy_no}.`);
      setEndorsePol(null);
      loadPolicies();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0f2544" }}>
          My Policies ({policies.length})
        </h1>
        <PolicyIssued style={{ width: 58, flexShrink: 0 }} />
      </div>

      {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
      {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

      {loading ? (
        <div className="card">Loading policies...</div>
      ) : policies.length === 0 ? (
        <div className="card">No policies found yet.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {policies.map((pol) => {
            const expanded = expandedId === pol.id;
            return (
              <div key={pol.id} className="card" style={{ padding: "20px 22px" }}>
                {/* Top row matching Screen 10 */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        background: "#e7f0ff",
                        color: "#2261e2",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Shield size={20} />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#0f2544" }}>
                        {pol.plan_name} – Health Insurance
                      </h3>
                      <div style={{ fontSize: 12.5, color: "#5b677a" }}>
                        Policy No: {pol.policy_no} · {pol.insurer} · Cover {formatCoverLabel(pol.sum_insured)} · Wording v{pol.wording_version}
                      </div>
                    </div>
                  </div>
                  <span className={`badge ${pol.status === "Active" ? "badge-green" : "badge-red"}`}>{pol.status}</span>
                </div>

                {/* Middle metadata row */}
                <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap", fontSize: 13.5, color: "#334155", paddingBottom: 14, borderBottom: "1px solid #edf2fa", marginBottom: 14 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Calendar size={15} color="#5b677a" /> {pol.start_date} – {pol.end_date}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Users size={15} color="#5b677a" /> {pol.members.length} Member{pol.members.length !== 1 ? "s" : ""}
                  </span>
                  <strong style={{ color: "#0f2544" }}>{formatINR(pol.premium_paid)} / year</strong>
                  {pol.status === "Active" && pol.days_until_renewal <= 60 && (
                    <span className="badge badge-amber">Renewal due in {pol.days_until_renewal} days</span>
                  )}
                </div>

                {/* Bottom bar matching Screen 10 */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      background: "#edf9f0",
                      color: "#047857",
                      padding: "6px 12px",
                      borderRadius: 9,
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    <CheckCircle2 size={14} /> Free-look period ends on {pol.free_look_end}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="btn btn-outline btn-sm" onClick={() => setExpandedId(expanded ? null : pol.id)}>
                      {expanded ? "Hide Details" : "View Policy"}
                    </button>
                    {pol.status === "Active" && (
                      <button className="btn btn-primary btn-sm" onClick={() => onRaiseClaimForPolicy(pol)}>
                        <FileText size={14} /> Raise a Claim
                      </button>
                    )}
                  </div>
                </div>

                {expanded && (
                  <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #edf2fa", display: "flex", flexDirection: "column", gap: 12 }}>
                    <div className="grid-3" style={{ background: "#f8fafc", padding: 12, borderRadius: 10, fontSize: 13 }}>
                      <div><strong>Members:</strong> {pol.members.map((m) => `${m.name} (${m.age})`).join(", ")}</div>
                      <div><strong>Nominee:</strong> {pol.nominee_name} ({pol.nominee_relationship})</div>
                      <div><strong>Address:</strong> {pol.address}</div>
                    </div>
                    {pol.status === "Cancelled" && pol.refund_amount !== null && (
                      <div style={{ fontSize: 13, color: "#4b5e7a" }}>
                        Free-look refund processed: <strong>{formatINR(pol.refund_amount)}</strong>
                      </div>
                    )}
                    {pol.status === "Active" && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button className="btn btn-outline btn-sm" onClick={() => handleRenew(pol)}>
                          <RefreshCw size={13} /> Renew Now
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEndorsePol(pol);
                            setEndorseForm({ address: pol.address, nominee_name: pol.nominee_name, nominee_relationship: pol.nominee_relationship });
                          }}
                        >
                          <Edit3 size={13} /> Update Address / Nominee
                        </button>
                        <button className="btn btn-outline btn-sm" onClick={() => onAskAboutPolicy(pol)}>
                          <Bot size={13} /> Ask AI about Wording v{pol.wording_version}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleCancelFreeLook(pol)}>
                          <XCircle size={13} /> Cancel (Free-Look)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {endorsePol && (
        <form className="card" onSubmit={handleEndorseSave} style={{ borderColor: "var(--primary)" }}>
          <h3 style={{ margin: "0 0 12px" }}>Endorse Policy {endorsePol.policy_no}</h3>
          <div className="grid-3" style={{ marginBottom: 12 }}>
            <div><label className="label">Address</label><input className="input" value={endorseForm.address} onChange={(e) => setEndorseForm({ ...endorseForm, address: e.target.value })} /></div>
            <div><label className="label">Nominee Name</label><input className="input" value={endorseForm.nominee_name} onChange={(e) => setEndorseForm({ ...endorseForm, nominee_name: e.target.value })} /></div>
            <div><label className="label">Relationship</label><input className="input" value={endorseForm.nominee_relationship} onChange={(e) => setEndorseForm({ ...endorseForm, nominee_relationship: e.target.value })} /></div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Endorsement</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEndorsePol(null)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
