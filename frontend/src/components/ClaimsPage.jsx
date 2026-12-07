import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Circle, Upload } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";
import { ClaimTracking } from "./Illustrations";

export default function ClaimsPage({ user, initialPolicy }) {
  const [tab, setTab] = useState("raise"); // raise or track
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
    setErr("");
    try {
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
    } catch (e) {
      setErr(e.message || "Unable to load claims.");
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top Tabs matching Screen 11 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #dbe6f5", paddingBottom: 8 }}>
        <div style={{ display: "flex", gap: 22 }}>
          <button
            type="button"
            onClick={() => setTab("raise")}
            style={{
              background: "none",
              border: "none",
              borderBottom: tab === "raise" ? "2.5px solid #2261e2" : "2.5px solid transparent",
              padding: "6px 4px",
              fontWeight: 700,
              fontSize: 15,
              color: tab === "raise" ? "#2261e2" : "#5b677a",
              cursor: "pointer",
            }}
          >
            Raise a Claim
          </button>
          <button
            type="button"
            onClick={() => setTab("track")}
            style={{
              background: "none",
              border: "none",
              borderBottom: tab === "track" ? "2.5px solid #2261e2" : "2.5px solid transparent",
              padding: "6px 4px",
              fontWeight: 700,
              fontSize: 15,
              color: tab === "track" ? "#2261e2" : "#5b677a",
              cursor: "pointer",
            }}
          >
            Track Claim ({claims.length})
          </button>
        </div>

        {claims.length > 0 && (
          <select
            className="select"
            style={{ width: "auto", padding: "6px 34px 6px 12px", fontSize: 13 }}
            value={selectedClaim?.id || ""}
            onChange={(e) => setSelectedClaim(claims.find((c) => String(c.id) === e.target.value))}
          >
            {claims.map((c) => (
              <option key={c.id} value={c.id}>{c.claim_no} ({c.status})</option>
            ))}
          </select>
        )}
      </div>

      {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
      {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

      {/* 2-Column Split matching Screen 11 */}
      <div style={{ display: "grid", gridTemplateColumns: "1.35fr 0.85fr", gap: 18, alignItems: "start", width: "100%" }}>
        {tab === "raise" ? (
          <form className="card" onSubmit={handleRaiseClaim} style={{ padding: "20px 22px" }}>
            <div className="grid-2" style={{ gap: 12, marginBottom: 14 }}>
              <div>
                <label className="label">Select Policy *</label>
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
                <label className="label">Member *</label>
                <select className="select" value={form.member_id} onChange={(e) => setForm({ ...form, member_id: e.target.value })}>
                  {(currentPol?.members || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12, marginBottom: 14 }}>
              <div>
                <label className="label">Hospital Name & City *</label>
                <input className="input" value={form.hospital} onChange={(e) => setForm({ ...form, hospital: e.target.value })} required />
              </div>
              <div>
                <label className="label">Claim Mode *</label>
                <select className="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                  <option value="cashless">Cashless</option>
                  <option value="reimbursement">Reimbursement</option>
                </select>
              </div>
              <div>
                <label className="label">Admission Date *</label>
                <input className="input" type="date" value={form.admission_date} onChange={(e) => setForm({ ...form, admission_date: e.target.value })} required />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="label">Estimated Amount (₹) *</label>
                  <input className="input" type="number" value={form.estimate} onChange={(e) => setForm({ ...form, estimate: e.target.value })} required />
                </div>
                <div>
                  <label className="label">Consumables (₹)</label>
                  <input className="input" type="number" value={form.consumables_amount} onChange={(e) => setForm({ ...form, consumables_amount: e.target.value })} />
                </div>
              </div>
            </div>

            {selectedClaim && (
              <div style={{ marginBottom: 16 }}>
                <label className="label">Upload Documents ({selectedClaim.claim_no})</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {selectedClaim.documents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => d.status !== "Received" && handleUploadDoc(selectedClaim.id, d.doc_type)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 11px",
                        borderRadius: 9,
                        border: "1px solid #dbe6f5",
                        background: d.status === "Received" ? "#edf9f0" : "#f8fafc",
                        color: d.status === "Received" ? "#047857" : "#4b5e7a",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: d.status === "Received" ? "default" : "pointer",
                      }}
                    >
                      {d.status === "Received" ? <CheckCircle2 size={13} /> : <Upload size={13} />}
                      {d.doc_type}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-sm">Submit Claim Intimation</button>
          </form>
        ) : (
          <div className="card" style={{ padding: "18px 20px" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>My Claims History</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {claims.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedClaim(c)}
                  style={{
                    padding: 13,
                    borderRadius: 11,
                    border: selectedClaim?.id === c.id ? "1.5px solid #2261e2" : "1px solid #dbe6f5",
                    background: selectedClaim?.id === c.id ? "#f0f5ff" : "#fff",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{c.claim_no} · {c.member_name}</strong>
                    <span className={`badge ${c.decision === "Approved" ? "badge-green" : c.decision === "Rejected" ? "badge-red" : "badge-blue"}`}>
                      {c.decision || c.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#5b677a", marginTop: 4 }}>
                    {c.hospital} · {c.mode} · Estimate {formatINR(c.estimate)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Right Claim Tracker Card matching Screen 11 */}
        {selectedClaim ? (
          <div className="card" style={{ padding: "20px 22px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f2544" }}>
                Claim Tracker – {selectedClaim.claim_no}
              </h3>
              <ClaimTracking style={{ width: 58, flexShrink: 0 }} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 14 }}>
              {selectedClaim.tracker.map((st, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 11 }}>
                  {st.status === "completed" ? (
                    <CheckCircle2 size={20} color="#10b981" style={{ marginTop: 2, flexShrink: 0 }} />
                  ) : st.status === "in_progress" ? (
                    <Clock size={20} color="#2261e2" style={{ marginTop: 2, flexShrink: 0 }} />
                  ) : (
                    <Circle size={20} color="#cbd5e1" style={{ marginTop: 2, flexShrink: 0 }} />
                  )}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f2544" }}>{st.step}</div>
                    <div style={{ fontSize: 12, color: st.status === "in_progress" ? "#2261e2" : "#64748b" }}>
                      {st.date || (st.status === "in_progress" ? "In Progress" : "Pending")}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {selectedClaim.eligibility_notes && (
              <div style={{ background: "#f0f5ff", padding: 10, borderRadius: 9, fontSize: 12, color: "#1e3a6d", marginBottom: 10 }}>
                {selectedClaim.eligibility_notes}
              </div>
            )}

            {selectedClaim.decision && (
              <div style={{ background: "#edf9f0", padding: 10, borderRadius: 9, fontSize: 12.5, color: "#065f46" }}>
                <strong>{selectedClaim.decision}</strong>{" "}
                {selectedClaim.approved_amount !== null && `(${formatINR(selectedClaim.approved_amount)})`}
              </div>
            )}
          </div>
        ) : (
          <div className="card" style={{ padding: "20px 22px", color: "#5b677a", fontSize: 13.5 }}>
            <strong>Claim Tracker</strong>
            <p style={{ margin: "6px 0 0" }}>Submit a claim on the left or select an active claim to track every stage.</p>
          </div>
        )}
      </div>
    </div>
  );
}
