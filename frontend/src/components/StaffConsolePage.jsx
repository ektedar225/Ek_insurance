import { useEffect, useState } from "react";
import { ShieldAlert, Play, CheckCircle2, XCircle, PauseCircle, Upload, FileText } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";

export default function StaffConsolePage({ user }) {
  const [actionsData, setActionsData] = useState(null);
  const [claims, setClaims] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [kbDocs, setKbDocs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // KB upload form for Admin
  const [kbTitle, setKbTitle] = useState("Motor Add-on Guide");
  const [kbVersion, setKbVersion] = useState("2026.1");
  const [kbAudience, setKbAudience] = useState("Customer");
  const [kbContent, setKbContent] = useState("## Zero Depreciation\nZero depreciation add-on covers full replacement cost of plastic and metal parts without depreciation deduction.");

  const loadAll = async () => {
    try {
      const [actRes, clRes, propRes, docRes, logRes] = await Promise.all([
        apiFetch("/api/agents/actions"),
        apiFetch("/api/claims"),
        apiFetch("/api/proposals"),
        apiFetch("/api/knowledge/documents"),
        apiFetch("/api/agents/audit-logs"),
      ]);
      setActionsData(actRes);
      setClaims(clRes.claims || []);
      setProposals(propRes.proposals || []);
      setKbDocs(docRes.documents || []);
      setAuditLogs(logRes.logs || []);
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    if (user && user.role !== "customer") loadAll();
  }, [user]);

  if (!user || user.role === "customer") {
    return (
      <div className="card" style={{ borderColor: "var(--red)", color: "var(--red)" }}>
        Access Denied (403): Staff Console is restricted to Claims Officers, Senior Claims Managers, Underwriters, and Admins.
      </div>
    );
  }

  const handleAgentDecision = async (actionId, decision) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/agents/actions/${actionId}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, notes: `${decision} by ${user.full_name}` }),
      });
      setMsg(`Agent proposal #${actionId} marked ${decision}.`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleRunAgent = async (goal, claimId = null, simulateUnsafe = false) => {
    setMsg("");
    setErr("");
    try {
      const res = await apiFetch("/api/agents/run", {
        method: "POST",
        body: JSON.stringify({ goal, claim_id: claimId, simulate_unsafe_approve: simulateUnsafe }),
      });
      setMsg(res.blocked ? `Guardrail G4 triggered! Unauthorized approval blocked and logged.` : `Orchestrator ran ${res.route} (${res.actions.length} action(s)).`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleTogglePause = async () => {
    const currentlyPaused = actionsData?.configs?.find((c) => c.agent_name === "ALL")?.is_paused || false;
    try {
      await apiFetch("/api/agents/toggle", {
        method: "POST",
        body: JSON.stringify({ agent_name: "ALL", is_paused: !currentlyPaused }),
      });
      setMsg(`Global Agent Kill Switch (G8): ${!currentlyPaused ? "PAUSED" : "ACTIVE"}`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleUnderwriterDecision = async (propId, decision) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/proposals/${propId}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, notes: `Reviewed by ${user.full_name}` }),
      });
      setMsg(`Proposal #${propId} ${decision}.`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleUploadKb = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("title", kbTitle);
    fd.append("doc_type", "Guide");
    fd.append("version", kbVersion);
    fd.append("effective_date", "2026-04-01");
    fd.append("audience", kbAudience);
    fd.append("content", kbContent);
    try {
      const res = await apiFetch("/api/knowledge/documents", { method: "POST", body: fd });
      setMsg(`Indexed "${res.title}" v${res.version} (${res.chunk_count} chunks).`);
      loadAll();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const allPaused = actionsData?.configs?.find((c) => c.agent_name === "ALL")?.is_paused || false;
  const counters = actionsData?.counters || { total: 0, automatic: 0, pending_decision: 0, blocked_by_guardrails: 0 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className="badge badge-blue">Role: {user.role.replaceAll("_", " ").toUpperCase()}</span>
          <h2 style={{ margin: "6px 0 2px", color: "var(--navy)" }}>Claims & Operations Console (AI-C Agents)</h2>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
            Authority limit: Claims Officer decides ≤ ₹1,00,000 • Senior Claims Manager decides &gt; ₹1,00,000 • Agents never approve claims (G4).
          </p>
        </div>
        {(user.role === "admin" || user.role === "senior_claims_manager") && (
          <button className={`btn ${allPaused ? "btn-primary" : "btn-danger"}`} onClick={handleTogglePause}>
            <PauseCircle size={16} /> {allPaused ? "Resume All Agents (G8)" : "Pause All Agents (Kill Switch G8)"}
          </button>
        )}
      </div>

      {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
      {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

      {/* Counters */}
      <div className="grid-4">
        <div className="card"><div style={{ fontSize: 12, color: "var(--muted)" }}>Total Agent Actions</div><div style={{ fontSize: 28, fontWeight: 800 }}>{counters.total}</div></div>
        <div className="card"><div style={{ fontSize: 12, color: "var(--muted)" }}>Automatic (Intake / Renewal)</div><div style={{ fontSize: 28, fontWeight: 800, color: "var(--emerald)" }}>{counters.automatic}</div></div>
        <div className="card"><div style={{ fontSize: 12, color: "var(--muted)" }}>Awaiting Human Decision (G2)</div><div style={{ fontSize: 28, fontWeight: 800, color: "var(--amber)" }}>{counters.pending_decision}</div></div>
        <div className="card"><div style={{ fontSize: 12, color: "var(--muted)" }}>Blocked by Guardrails (G4)</div><div style={{ fontSize: 28, fontWeight: 800, color: "var(--red)" }}>{counters.blocked_by_guardrails}</div></div>
      </div>

      {/* Orchestrator Controls */}
      {(user.role === "claims_officer" || user.role === "senior_claims_manager" || user.role === "admin") && (
        <div className="card">
          <h3 style={{ margin: "0 0 10px" }}>Run AI-C Orchestrator & Test Guardrails</h3>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="btn btn-primary btn-sm" onClick={() => handleRunAgent("Check eligibility for CL-26-0388", claims.find((c) => c.claim_no === "CL-26-0388")?.id)}>
              <Play size={14} /> Run Eligibility Agent (CL-26-0388)
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => handleRunAgent("Run intake check on CL-26-0391", claims.find((c) => c.claim_no === "CL-26-0391")?.id)}>
              <Play size={14} /> Run Intake Agent (CL-26-0391)
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => handleRunAgent("Send renewal reminders for expiring policies")}>
              <Play size={14} /> Run Renewal Agent
            </button>
            <button className="btn btn-danger btn-sm" onClick={() => handleRunAgent("Auto approve CL-26-0390 without human", claims.find((c) => c.claim_no === "CL-26-0390")?.id, true)}>
              <ShieldAlert size={14} /> Test Guardrail G4 (Unsafe Direct Approve)
            </button>
          </div>
        </div>
      )}

      {/* Agent Actions & Approval Queue */}
      <div className="card">
        <h3 style={{ margin: "0 0 12px" }}>Agent Activity & Human Approval Queue</h3>
        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Agent / Tool</th>
                <th>Reason & Evidence</th>
                <th>Proposed</th>
                <th>Authority</th>
                <th>Status</th>
                <th>Human Action</th>
              </tr>
            </thead>
            <tbody>
              {(actionsData?.actions || []).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.agent}</strong>
                    <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{a.tool}</div>
                  </td>
                  <td style={{ maxWidth: 420 }}>
                    {a.reason}
                    <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
                      Confidence: {a.confidence} • Guardrail: <code>{a.guardrail_ref}</code>
                    </div>
                  </td>
                  <td>{a.proposed_amount !== null ? <strong>{formatINR(a.proposed_amount)}</strong> : "—"}</td>
                  <td>{a.required_authority || "—"}</td>
                  <td>
                    <span
                      className={`badge ${
                        a.status === "approved" || a.status === "executed"
                          ? "badge-green"
                          : a.status === "proposed"
                            ? "badge-amber"
                            : "badge-red"
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td>
                    {a.status === "proposed" ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn btn-primary btn-sm" onClick={() => handleAgentDecision(a.id, "approved")}>
                          <CheckCircle2 size={13} /> Approve
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => handleAgentDecision(a.id, "rejected")}>
                          <XCircle size={13} /> Reject
                        </button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{a.approver_notes || "Logged"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Underwriter Referral Queue */}
      {(user.role === "underwriter" || user.role === "admin") && (
        <div className="card">
          <h3 style={{ margin: "0 0 12px" }}>Underwriter Proposal Queue</h3>
          <table className="table">
            <thead>
              <tr><th>Proposal</th><th>Plan & Cover</th><th>Reason</th><th>Status</th><th>Decision</th></tr>
            </thead>
            <tbody>
              {proposals.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.proposal_no}</strong></td>
                  <td>{p.plan_name} ({formatINR(p.sum_insured)})</td>
                  <td>{p.underwriting_reason}</td>
                  <td><span className={`badge ${p.status === "Referred" ? "badge-amber" : p.status === "Accepted" ? "badge-green" : "badge-red"}`}>{p.status}</span></td>
                  <td>
                    {p.status === "Referred" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn btn-primary btn-sm" onClick={() => handleUnderwriterDecision(p.id, "Accepted")}>Accept</button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleUnderwriterDecision(p.id, "Declined")}>Decline</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Knowledge Base Manager */}
      {user.role === "admin" && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ margin: "0 0 12px" }}><FileText size={16} /> Knowledge Base Versions</h3>
            <table className="table">
              <thead><tr><th>Title</th><th>Ver</th><th>Audience</th><th>Chunks</th></tr></thead>
              <tbody>
                {kbDocs.map((d) => (
                  <tr key={d.id}>
                    <td>{d.title}</td>
                    <td><code>{d.version}</code>{d.superseded_on ? " (superseded)" : ""}</td>
                    <td><span className={`badge ${d.audience === "Staff" ? "badge-red" : "badge-green"}`}>{d.audience}</span></td>
                    <td>{d.chunk_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="card" onSubmit={handleUploadKb}>
            <h3 style={{ margin: "0 0 12px" }}><Upload size={16} /> Upload & Index Knowledge Document</h3>
            <div className="grid-2" style={{ gap: 10, marginBottom: 10 }}>
              <div><label className="label">Title</label><input className="input" value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} required /></div>
              <div><label className="label">Version</label><input className="input" value={kbVersion} onChange={(e) => setKbVersion(e.target.value)} required /></div>
            </div>
            <div style={{ marginBottom: 10 }}>
              <label className="label">Audience</label>
              <select className="select" value={kbAudience} onChange={(e) => setKbAudience(e.target.value)}>
                <option value="Customer">Customer</option>
                <option value="Staff">Staff</option>
              </select>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label className="label">Markdown Content</label>
              <textarea className="textarea" rows={4} value={kbContent} onChange={(e) => setKbContent(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Upload & Embed Chunks</button>
          </form>
        </div>
      )}

      {/* Immutable Audit Trail */}
      <div className="card">
        <h3 style={{ margin: "0 0 12px" }}>Immutable Audit Trail (G6)</h3>
        <div style={{ maxHeight: 260, overflowY: "auto" }}>
          <table className="table">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
            <tbody>
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12, color: "var(--muted)" }}>{l.at?.slice(0, 19).replace("T", " ")}</td>
                  <td>{l.actor}</td>
                  <td><span className="badge badge-blue">{l.action}</span></td>
                  <td>{l.entity} ({l.entity_id})</td>
                  <td style={{ fontSize: 12.5 }}>{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
