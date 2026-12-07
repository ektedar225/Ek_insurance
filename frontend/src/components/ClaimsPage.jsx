import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Upload, PlusCircle } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";
import { ClaimTracking } from "./Illustrations";

export default function ClaimsPage({ user, initialPolicy }) {
  const [tab, setTab] = useState(initialPolicy ? "raise" : "track");
  const [policies, setPolicies] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [form, setForm] = useState({
    policy_id: initialPolicy?.id || "",
    member_id: initialPolicy?.members?.[0]?.id || "",
    hospital: "Sunrise Care Hospital, Pune",
    admission_date: "2026-11-24",
    mode: "cashless",
    estimate: "125000",
    consumables_amount: "12500",
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = async () => {
    const [pRes, cRes] = await Promise.all([apiFetch("/api/policies"), apiFetch("/api/claims")]);
    const activePols = (pRes.policies || []).filter((p) => p.status === "Active");
    setPolicies(activePols);
    const clList = cRes.claims || [];
    setClaims(clList);
    if (clList.length > 0 && !selectedClaim) {
      setSelectedClaim(clList[0]);
    } else if (selectedClaim) {
      const updated = clList.find((x) => x.id === selectedClaim.id);
      if (updated) setSelectedClaim(updated);
    }
    if (!form.policy_id && activePols.length > 0) {
      setForm((f) => ({
        ...f,
        policy_id: activePols[0].id,
        member_id: activePols[0].members?.[0]?.id || "",
      }));
    }
  };

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  const currentPol = policies.find((p) => String(p.id) === String(form.policy_id));

  const handleRaiseClaim = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const created = await apiFetch("/api/claims", {
        method: "POST",
        body: JSON.stringify({
          policy_id: Number(form.policy_id),
          member_id: Number(form.member_id),
          hospital: form.hospital,
          admission_date: form.admission_date,
          mode: form.mode,
          estimate: Number(form.estimate),
          consumables_amount: Number(form.consumables_amount || 0),
        }),
      });
      setMsg(`Claim ${created.claim_no} raised successfully.`);
      setSelectedClaim(created);
      setTab("track");
      loadData();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleUploadDoc = async (claimId, docType) => {
    const fd = new FormData();
    fd.append("doc_type", docType);
    fd.append("file_name", `${docType.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.pdf`);
    try {
      const updated = await apiFetch(`/api/claims/${claimId}/documents`, {
        method: "POST",
        body: fd,
      });
      setSelectedClaim(updated);
      loadData();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <ClaimTracking className="spot-art-sm" />
          <h2 style={{ margin: 0, color: "var(--navy)" }}>Claims Center</h2>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className={`btn btn-sm ${tab === "track" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("track")}>
            Track Claims ({claims.length})
          </button>
          <button className={`btn btn-sm ${tab === "raise" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("raise")}>
            <PlusCircle size={15} /> Raise a Claim
          </button>
        </div>
      </div>

      {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
      {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

      {tab === "raise" ? (
        <form className="card" onSubmit={handleRaiseClaim}>
          <h3 style={{ margin: "0 0 14px" }}>Raise a Health Claim</h3>
          <div className="grid-2" style={{ gap: 14 }}>
            <div>
              <label className="label">Select Active Policy</label>
              <select
                className="select"
                value={form.policy_id}
                onChange={(e) => {
                  const p = policies.find((x) => String(x.id) === e.target.value);
                  setForm({ ...form, policy_id: e.target.value, member_id: p?.members?.[0]?.id || "" });
                }}
              >
                {policies.map((p) => (
                  <option key={p.id} value={p.id}>{p.policy_no} — {p.plan_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Insured Member</label>
              <select className="select" value={form.member_id} onChange={(e) => setForm({ ...form, member_id: e.target.value })}>
                {(currentPol?.members || []).map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.relationship})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Hospital Name & City</label>
              <input className="input" value={form.hospital} onChange={(e) => setForm({ ...form, hospital: e.target.value })} required />
            </div>
            <div>
              <label className="label">Admission Date</label>
              <input className="input" type="date" value={form.admission_date} onChange={(e) => setForm({ ...form, admission_date: e.target.value })} required />
            </div>
            <div>
              <label className="label">Claim Mode</label>
              <select className="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                <option value="cashless">Cashless</option>
                <option value="reimbursement">Reimbursement</option>
              </select>
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              <div>
                <label className="label">Estimated Amount (₹)</label>
                <input className="input" type="number" value={form.estimate} onChange={(e) => setForm({ ...form, estimate: e.target.value })} required />
              </div>
              <div>
                <label className="label">Consumables (₹)</label>
                <input className="input" type="number" value={form.consumables_amount} onChange={(e) => setForm({ ...form, consumables_amount: e.target.value })} />
              </div>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button type="submit" className="btn btn-primary">Submit Claim Intimation</button>
          </div>
        </form>
      ) : (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <h3 style={{ margin: "0 0 12px" }}>My Claims</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {claims.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedClaim(c)}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    border: selectedClaim?.id === c.id ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    background: selectedClaim?.id === c.id ? "var(--primary-light)" : "#fff",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{c.claim_no} • {c.member_name}</strong>
                    <span className={`badge ${c.decision === "Approved" ? "badge-green" : c.decision === "Rejected" ? "badge-red" : "badge-blue"}`}>
                      {c.decision || c.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
                    {c.hospital} • {c.mode} • Estimate {formatINR(c.estimate)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {selectedClaim && (
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div>
                  <h3 style={{ margin: 0 }}>Claim Tracker — {selectedClaim.claim_no}</h3>
                  <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    Policy {selectedClaim.policy_no} ({selectedClaim.plan_name}, wording v{selectedClaim.wording_version})
                  </div>
                </div>
                <span className="badge badge-blue">{selectedClaim.mode.toUpperCase()}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
                {selectedClaim.tracker.map((st, idx) => (
                  <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 12px", borderRadius: 10, background: "#f8fafc" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      {st.status === "completed" ? (
                        <CheckCircle2 size={18} color="#10b981" />
                      ) : (
                        <Clock size={18} color={st.status === "in_progress" ? "#1a64db" : "#94a3b8"} />
                      )}
                      <span style={{ fontWeight: 600, fontSize: 13.5 }}>{st.step}</span>
                    </div>
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>{st.date || st.status.replace("_", " ")}</span>
                  </div>
                ))}
              </div>

              {selectedClaim.eligibility_notes && (
                <div style={{ background: "#f0f5ff", padding: 12, borderRadius: 10, fontSize: 12.5, marginBottom: 14 }}>
                  <strong>Eligibility Note:</strong> {selectedClaim.eligibility_notes}
                </div>
              )}

              {selectedClaim.decision && (
                <div style={{ background: "var(--emerald-bg)", padding: 12, borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
                  <strong>Decision: {selectedClaim.decision}</strong>{" "}
                  {selectedClaim.approved_amount !== null && `(${formatINR(selectedClaim.approved_amount)})`} — {selectedClaim.decision_notes}
                </div>
              )}

              <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>Claim Documents</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {selectedClaim.documents.map((d) => (
                  <div key={d.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 9, fontSize: 13 }}>
                    <div>
                      <strong>{d.doc_type}</strong>
                      {d.file_name && <span style={{ color: "var(--muted)", marginLeft: 8 }}>({d.file_name})</span>}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={`badge ${d.status === "Received" ? "badge-green" : "badge-amber"}`}>{d.status}</span>
                      {d.status !== "Received" && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleUploadDoc(selectedClaim.id, d.doc_type)}>
                          <Upload size={13} /> Upload
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
