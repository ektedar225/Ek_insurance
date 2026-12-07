import { useEffect, useState } from "react";
import { RefreshCw, FileText, XCircle, Edit3, ShieldCheck } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { PolicyIssued } from "./Illustrations";

export default function DashboardPoliciesPage({ user, onRaiseClaimForPolicy, onAskAboutPolicy }) {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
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
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <PolicyIssued className="spot-art-sm" />
        <div>
          <h2 style={{ margin: 0, color: "var(--navy)" }}>My Policies</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13.5, color: "var(--muted)" }}>
            Policyholder: <strong>{user?.full_name}</strong> • Masked PAN: <code>{user?.pan_masked || "—"}</code>
          </p>
        </div>
        <div style={{ fontSize: 12.5, background: "#f0f5ff", padding: "8px 14px", borderRadius: 10, color: "var(--primary-dark)" }}>
          <strong>Waiting period reminder:</strong> 30 days initial (accidents covered day 1) • PED waiting period per wording version at start date.
        </div>
      </div>

      {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
      {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

      {loading ? (
        <div className="card">Loading policies...</div>
      ) : policies.length === 0 ? (
        <div className="card">No policies found yet.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {policies.map((pol) => (
            <div key={pol.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h3 style={{ margin: 0, color: "var(--navy)" }}>{pol.plan_name} — {pol.insurer}</h3>
                    <span className={`badge ${pol.status === "Active" ? "badge-green" : "badge-red"}`}>{pol.status}</span>
                    <span className="badge badge-blue">Wording v{pol.wording_version}</span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                    Policy No: <strong>{pol.policy_no}</strong> • Sum Insured: <strong>{formatCoverLabel(pol.sum_insured)}</strong> • Paid: <strong>{formatINR(pol.premium_paid)}/yr</strong>
                  </div>
                </div>

                {pol.status === "Active" && pol.days_until_renewal <= 60 && (
                  <span className="badge badge-amber">
                    Renewal due in {pol.days_until_renewal} days (Grace until {pol.grace_period_end})
                  </span>
                )}
              </div>

              <div className="grid-4" style={{ background: "#f8fafc", padding: 14, borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
                <div><div style={{ color: "var(--muted)", fontSize: 11.5 }}>Policy Period</div><strong>{pol.start_date} → {pol.end_date}</strong></div>
                <div><div style={{ color: "var(--muted)", fontSize: 11.5 }}>Free-look Ends</div><strong>{pol.free_look_end}</strong></div>
                <div><div style={{ color: "var(--muted)", fontSize: 11.5 }}>Members Covered</div><strong>{pol.members.map((m) => `${m.name} (${m.age})`).join(", ")}</strong></div>
                <div><div style={{ color: "var(--muted)", fontSize: 11.5 }}>Nominee</div><strong>{pol.nominee_name} ({pol.nominee_relationship})</strong></div>
              </div>

              {pol.status === "Cancelled" && pol.refund_amount !== null && (
                <div style={{ marginBottom: 12, fontSize: 13, color: "var(--muted)" }}>
                  Free-look refund processed: <strong>{formatINR(pol.refund_amount)}</strong>
                </div>
              )}

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {pol.status === "Active" && (
                  <>
                    <button className="btn btn-primary btn-sm" onClick={() => onRaiseClaimForPolicy(pol)}>
                      <FileText size={14} /> Raise a Claim
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => handleRenew(pol)}>
                      <RefreshCw size={14} /> Renew Now
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEndorsePol(pol);
                        setEndorseForm({ address: pol.address, nominee_name: pol.nominee_name, nominee_relationship: pol.nominee_relationship });
                      }}
                    >
                      <Edit3 size={14} /> Update Address / Nominee
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => onAskAboutPolicy(pol)}>
                      <ShieldCheck size={14} /> Ask AI about Wording v{pol.wording_version}
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleCancelFreeLook(pol)}>
                      <XCircle size={14} /> Cancel (Free-Look)
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {endorsePol && (
        <form className="card" onSubmit={handleEndorseSave} style={{ borderColor: "var(--primary)" }}>
          <h3 style={{ margin: "0 0 12px" }}>Endorse Policy {endorsePol.policy_no}</h3>
          <div className="grid-3" style={{ marginBottom: 12 }}>
            <div>
              <label className="label">Address</label>
              <input className="input" value={endorseForm.address} onChange={(e) => setEndorseForm({ ...endorseForm, address: e.target.value })} />
            </div>
            <div>
              <label className="label">Nominee Name</label>
              <input className="input" value={endorseForm.nominee_name} onChange={(e) => setEndorseForm({ ...endorseForm, nominee_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Relationship</label>
              <input className="input" value={endorseForm.nominee_relationship} onChange={(e) => setEndorseForm({ ...endorseForm, nominee_relationship: e.target.value })} />
            </div>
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
