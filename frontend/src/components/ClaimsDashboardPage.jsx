import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Inbox,
  Briefcase,
  CheckSquare,
  Bot,
  BarChart3,
  FileClock,
  Play,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ArrowRight,
  FileText,
} from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";

const STAFF_NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "queue", label: "Claims Queue", icon: Inbox },
  { id: "cases", label: "My Cases", icon: Briefcase },
  { id: "approvals", label: "Approvals", icon: CheckSquare },
  { id: "agents", label: "AI Agents (Assist)", icon: Bot },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "audit", label: "Audit Logs", icon: FileClock },
];

export default function ClaimsDashboardPage({ user }) {
  const [tab, setTab] = useState("dashboard");
  const [summary, setSummary] = useState(null);
  const [claims, setClaims] = useState([]);
  const [agentData, setAgentData] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadAll = async () => {
    try {
      const [sum, cl, ag, al] = await Promise.all([
        apiFetch("/api/admin/claims-summary"),
        apiFetch("/api/claims"),
        apiFetch("/api/agents/actions"),
        apiFetch("/api/agents/audit-logs"),
      ]);
      setSummary(sum);
      setClaims(cl.claims || []);
      setAgentData(ag);
      setAuditLogs(al.logs || []);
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
        Access Denied (403): Claims Staff Portal requires Claims Officer, Senior Claims Manager, Underwriter, or Admin role.
      </div>
    );
  }

  const handleProposalDecision = async (actionId, decision) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/agents/actions/${actionId}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, notes: `${decision} by ${user.full_name}` }),
      });
      setMsg(`Proposal #${actionId} ${decision} successfully.`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleDirectClaimDecision = async (claimId, decision, amount = null) => {
    setMsg("");
    setErr("");
    try {
      const updated = await apiFetch(`/api/claims/${claimId}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          approved_amount: amount,
          notes: `Decided (${decision}) by ${user.full_name}`,
        }),
      });
      setMsg(`Claim ${updated.claim_no} marked ${updated.decision}.`);
      setSelectedClaim(updated);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleRunAgent = async (goal, claimId = null, unsafe = false) => {
    setMsg("");
    setErr("");
    try {
      const res = await apiFetch("/api/agents/run", {
        method: "POST",
        body: JSON.stringify({ goal, claim_id: claimId, simulate_unsafe_approve: unsafe }),
      });
      setMsg(res.blocked ? "Guardrail G4 blocked direct agent approval and logged the event." : `Agent ${res.route} completed (${res.actions.length} action(s)).`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const kpis = summary?.kpis || { open_claims: 0, intimated: 0, docs_complete: 0, eligibility_check: 0, decision_pending: 0, sla_pct: 94 };
  const pendingRows = summary?.pending_approvals || [];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 20, alignItems: "start" }}>
      {/* Claims Staff Sidebar */}
      <aside
        style={{
          background: "var(--navy)",
          color: "#cbd5e1",
          borderRadius: 16,
          padding: "16px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#64748b", padding: "4px 10px 8px" }}>
          CLAIMS STAFF PORTAL
        </div>
        {STAFF_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} className={`side-btn ${tab === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}>
              <Icon size={16} /> {item.label}
            </button>
          );
        })}
      </aside>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
        {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

        {tab === "dashboard" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <h2 style={{ margin: 0, color: "var(--navy)" }}>Claims Dashboard</h2>
              <span className="badge badge-blue">
                {user.role === "claims_officer" ? "Claims Officer (Authority ≤ ₹1,00,000)" : `${user.role.replaceAll("_", " ").toUpperCase()} (Full Authority)`}
              </span>
            </div>

            {/* 5 KPI Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 12 }}>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Open Claims</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "var(--navy)" }}>{kpis.open_claims}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Intimated</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "var(--primary)" }}>{kpis.intimated}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Docs Complete</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "var(--emerald)" }}>{kpis.docs_complete}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Eligibility Check</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#7c3aed" }}>{kpis.eligibility_check}</div>
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Decision Pending</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "var(--amber)" }}>{kpis.decision_pending}</div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr", gap: 18 }}>
              {/* My Pending Approvals */}
              <div className="card">
                <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>
                  My Pending Approvals ({user.role === "claims_officer" ? "Up to ₹1,00,000" : "All Proposals"})
                </h3>
                {pendingRows.length === 0 ? (
                  <p style={{ color: "var(--muted)", fontSize: 13.5 }}>No pending proposals right now.</p>
                ) : (
                  <table className="table">
                    <thead><tr><th>Claim No.</th><th>Customer</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {pendingRows.map((row) => (
                        <tr key={row.action_id}>
                          <td><strong>{row.claim_no}</strong></td>
                          <td>{row.customer_name}</td>
                          <td><strong>{formatINR(row.amount)}</strong></td>
                          <td><span className="badge badge-green">{row.status}</span></td>
                          <td>
                            {row.within_caller_authority ? (
                              <div style={{ display: "flex", gap: 6 }}>
                                <button className="btn btn-primary btn-sm" onClick={() => handleProposalDecision(row.action_id, "approved")}>
                                  Approve
                                </button>
                                <button className="btn btn-ghost btn-sm" onClick={() => { setTab("queue"); }}>
                                  Review →
                                </button>
                              </div>
                            ) : (
                              <span className="badge badge-amber">Escalate (&gt;₹1L)</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* SLA Gauge */}
              <div className="card" style={{ textAlign: "center" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Claim Turnaround (SLA)</h3>
                <svg width="120" height="120" viewBox="0 0 42 42" style={{ margin: "0 auto" }}>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e2e8f0" strokeWidth="4.5" />
                  <circle
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="4.5"
                    strokeDasharray={`${kpis.sla_pct} ${100 - kpis.sla_pct}`}
                    strokeDashoffset="25"
                  />
                  <text x="21" y="22.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#0e2444">
                    {kpis.sla_pct}%
                  </text>
                </svg>
                <div style={{ fontWeight: 700, marginTop: 8 }}>Within 3 Working Days</div>
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Target: ≥ 90%</div>
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>Recent AI Agent Activity</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {(summary?.recent_agent_activity || []).slice(0, 5).map((a) => (
                    <div key={a.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "8px 10px", background: "#f8fafc", borderRadius: 8 }}>
                      <span><strong>{a.agent}:</strong> {a.reason.slice(0, 72)}...</span>
                      <span className={`badge ${a.status === "blocked" ? "badge-red" : a.status === "proposed" ? "badge-amber" : "badge-green"}`}>{a.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Quick Actions</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <button className="btn btn-primary" onClick={() => setTab("queue")}>
                    View Claims Queue <ArrowRight size={16} />
                  </button>
                  <button className="btn btn-outline" onClick={() => handleRunAgent("Check eligibility for CL-26-0388", claims.find((c) => c.claim_no === "CL-26-0388")?.id)}>
                    <Bot size={16} /> Run Eligibility Check (AI)
                  </button>
                  <button className="btn btn-ghost" onClick={() => handleRunAgent("Request missing documents on CL-26-0391", claims.find((c) => c.claim_no === "CL-26-0391")?.id)}>
                    <FileText size={16} /> Request Missing Documents (Intake Agent)
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {(tab === "queue" || tab === "cases") && (
          <div className="grid-2" style={{ alignItems: "start" }}>
            <div className="card">
              <h2 style={{ margin: "0 0 12px" }}>{tab === "cases" ? "My Assigned Cases" : "Claims Queue"}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {claims.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setSelectedClaim(c)}
                    style={{
                      padding: 13,
                      borderRadius: 12,
                      border: selectedClaim?.id === c.id ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                      background: selectedClaim?.id === c.id ? "var(--primary-light)" : "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{c.claim_no} • {c.member_name}</strong>
                      <span className={`badge ${c.decision === "Approved" ? "badge-green" : c.decision === "Rejected" ? "badge-red" : "badge-blue"}`}>
                        {c.decision || c.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
                      {c.hospital} • Estimate {formatINR(c.estimate)} • Consumables {formatINR(c.consumables_amount)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selectedClaim ? (
              <div className="card">
                <h3 style={{ margin: "0 0 8px" }}>Claim Review — {selectedClaim.claim_no}</h3>
                <p style={{ fontSize: 13, color: "var(--muted)", margin: "0 0 12px" }}>
                  Policy {selectedClaim.policy_no} ({selectedClaim.plan_name}, wording v{selectedClaim.wording_version})
                </p>
                {selectedClaim.eligibility_notes && (
                  <div style={{ background: "#f0f5ff", padding: 10, borderRadius: 8, fontSize: 13, marginBottom: 12 }}>
                    {selectedClaim.eligibility_notes}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDirectClaimDecision(selectedClaim.id, "Approved", selectedClaim.estimate - selectedClaim.consumables_amount)}
                  >
                    <CheckCircle2 size={14} /> Approve ({formatINR(selectedClaim.estimate - selectedClaim.consumables_amount)})
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => handleDirectClaimDecision(selectedClaim.id, "Rejected", 0)}>
                    <XCircle size={14} /> Reject
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={() => handleRunAgent("Eligibility check", selectedClaim.id)}>
                    <Bot size={14} /> Run AI Eligibility
                  </button>
                </div>
                <h4 style={{ margin: "0 0 8px", fontSize: 13.5 }}>Documents</h4>
                {selectedClaim.documents.map((d) => (
                  <div key={d.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                    <span>{d.doc_type}</span>
                    <span className={`badge ${d.status === "Received" ? "badge-green" : "badge-amber"}`}>{d.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card">Select a claim from the queue to inspect documents and decide.</div>
            )}
          </div>
        )}

        {(tab === "approvals" || tab === "agents") && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
              <h2 style={{ margin: 0 }}>AI-C Agent Proposals & Guardrails</h2>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary btn-sm" onClick={() => handleRunAgent("Check eligibility for CL-26-0388", claims.find((c) => c.claim_no === "CL-26-0388")?.id)}>
                  <Play size={14} /> Run Eligibility Agent
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => handleRunAgent("Auto approve CL-26-0390", claims.find((c) => c.claim_no === "CL-26-0390")?.id, true)}>
                  <ShieldAlert size={14} /> Test Guardrail G4
                </button>
              </div>
            </div>
            <table className="table">
              <thead><tr><th>Agent</th><th>Reason</th><th>Amount</th><th>Authority</th><th>Status</th><th>Decision</th></tr></thead>
              <tbody>
                {(agentData?.actions || []).map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.agent}</strong></td>
                    <td>{a.reason}</td>
                    <td>{a.proposed_amount !== null ? formatINR(a.proposed_amount) : "—"}</td>
                    <td>{a.required_authority || "—"}</td>
                    <td><span className={`badge ${a.status === "blocked" ? "badge-red" : a.status === "proposed" ? "badge-amber" : "badge-green"}`}>{a.status}</span></td>
                    <td>
                      {a.status === "proposed" ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="btn btn-primary btn-sm" onClick={() => handleProposalDecision(a.id, "approved")}>Approve</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => handleProposalDecision(a.id, "rejected")}>Reject</button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>{a.guardrail_ref}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "reports" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px" }}>Claims SLA & Authority Reports</h2>
            <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
              Turnaround SLA: <strong>{kpis.sla_pct}% within 3 working days</strong> • Guardrail G4 blocks: <strong>{agentData?.counters?.blocked_by_guardrails || 0}</strong>.
            </p>
          </div>
        )}

        {tab === "audit" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px" }}>Audit Logs</h2>
            <table className="table">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ fontSize: 12, color: "var(--muted)" }}>{l.at.slice(0, 19).replace("T", " ")}</td>
                    <td>{l.actor}</td>
                    <td><span className="badge badge-blue">{l.action}</span></td>
                    <td>{l.entity} ({l.entity_id})</td>
                    <td>{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
