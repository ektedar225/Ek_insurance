import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  Sliders,
  ShieldCheck,
  BookOpen,
  Users,
  Bot,
  FileClock,
  Settings,
  Upload,
  RefreshCw,
  PauseCircle,
  Flame,
  Save,
} from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";
import { getFirebaseConfig, isFirebaseConfigured } from "../utils/firebase";
import AuditPanel from "./AuditPanel";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "plans", label: "Plans & Products", icon: Package },
  { id: "rating", label: "Rating Engine", icon: Sliders },
  { id: "underwriting", label: "Underwriting Rules", icon: ShieldCheck },
  { id: "kb", label: "Knowledge Base (RAG)", icon: BookOpen },
  { id: "users", label: "Users & Roles", icon: Users },
  { id: "agents", label: "AI Agents", icon: Bot },
  { id: "audit", label: "Audit Logs", icon: FileClock },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function AdminDashboardPage({ user }) {
  const [tab, setTab] = useState("dashboard");
  const [overview, setOverview] = useState(null);
  const [plans, setPlans] = useState([]);
  const [factors, setFactors] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [kbDocs, setKbDocs] = useState([]);
  const [agentData, setAgentData] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Rating factor edit state
  const [editingFactor, setEditingFactor] = useState({});

  // KB upload state
  const [kbForm, setKbForm] = useState({
    title: "Family Shield Dental Rider",
    doc_type: "Guide",
    version: "2026.2",
    audience: "Customer",
    content: "## Dental Rider\nCovers routine dental scaling and extractions up to ₹5,000 per policy year.",
  });

  // Add Staff / Firebase User state
  const [newUserForm, setNewUserForm] = useState({ email: "", full_name: "", mobile: "+919876543999", role: "claims_officer" });

  // Firebase Settings form
  const [fbCfg, setFbCfg] = useState(() => getFirebaseConfig());
  const [backendFb, setBackendFb] = useState(null);

  const loadAll = async () => {
    try {
      const [ov, pl, rc, us, kb, ag, al, fb] = await Promise.all([
        apiFetch("/api/admin/overview"),
        apiFetch("/api/admin/plans"),
        apiFetch("/api/admin/rating-config"),
        apiFetch("/api/admin/users"),
        apiFetch("/api/knowledge/documents"),
        apiFetch("/api/agents/actions"),
        apiFetch("/api/agents/audit-logs"),
        apiFetch("/api/auth/firebase-status"),
      ]);
      setOverview(ov);
      setPlans(pl.plans || []);
      setFactors(rc.factors || []);
      setUsersList(us.users || []);
      setKbDocs(kb.documents || []);
      setAgentData(ag);
      setAuditLogs(al.logs || []);
      setBackendFb(fb);
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    if (user?.role === "admin") loadAll();
  }, [user]);

  if (!user || user.role !== "admin") {
    return (
      <div className="card" style={{ borderColor: "var(--red)", color: "var(--red)" }}>
        Access Denied (403): Admin Portal requires the Administrator role.
      </div>
    );
  }

  const handleSaveFactor = async (factorId) => {
    setMsg("");
    setErr("");
    try {
      const val = Number(editingFactor[factorId]);
      await apiFetch(`/api/admin/rating-config/${factorId}`, {
        method: "PATCH",
        body: JSON.stringify({ value: val }),
      });
      setMsg("Rating factor updated live in Python rating engine.");
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleUpdateRole = async (targetId, newRole, newStatus) => {
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/admin/users/${targetId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole, status: newStatus }),
      });
      setMsg("User role/status updated.");
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleUploadKb = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const fd = new FormData();
    fd.append("title", kbForm.title);
    fd.append("doc_type", kbForm.doc_type);
    fd.append("version", kbForm.version);
    fd.append("effective_date", "2026-04-01");
    fd.append("audience", kbForm.audience);
    fd.append("content", kbForm.content);
    try {
      const res = await apiFetch("/api/knowledge/documents", { method: "POST", body: fd });
      setMsg(`Indexed "${res.title}" v${res.version} (${res.chunk_count} chunks).`);
      loadAll();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleReindex = async (docId) => {
    setMsg("");
    try {
      const res = await apiFetch(`/api/knowledge/documents/${docId}/reindex`, { method: "POST" });
      setMsg(`Re-indexed document #${res.id} (${res.chunk_count} chunks).`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleToggleKillSwitch = async () => {
    const paused = agentData?.configs?.find((c) => c.agent_name === "ALL")?.is_paused || false;
    try {
      await apiFetch("/api/agents/toggle", {
        method: "POST",
        body: JSON.stringify({ agent_name: "ALL", is_paused: !paused }),
      });
      setMsg(`Global Agent Kill Switch (G8): ${!paused ? "PAUSED" : "ACTIVE"}`);
      loadAll();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleSaveFirebaseCfg = (e) => {
    e.preventDefault();
    localStorage.setItem("ek_firebase_config", JSON.stringify(fbCfg));
    setMsg("Firebase Web App configuration saved in browser! Google & Firebase Email login are now ready on portals.");
  };

  const kpis = overview?.kpis || { customers: 0, active_policies: 0, open_claims: 0, total_claims: 0, annual_premium: 0 };
  const months = overview?.policies_by_month || [];
  const maxMonthCount = Math.max(1, ...months.map((m) => m.count));
  const statusMap = overview?.claims_by_status || {};
  const totalClaims = Math.max(1, kpis.total_claims);

  const allPaused = agentData?.configs?.find((c) => c.agent_name === "ALL")?.is_paused || false;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 20, alignItems: "start" }}>
      {/* Dedicated Admin Sidebar */}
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
          ADMIN PORTAL
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`side-btn ${tab === item.id ? "active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={16} /> {item.label}
            </button>
          );
        })}
      </aside>

      {/* Main Content */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {msg && <div className="card" style={{ borderColor: "var(--emerald)", background: "var(--emerald-bg)", color: "#065f46" }}>{msg}</div>}
        {err && <div className="card" style={{ borderColor: "var(--red)", background: "var(--red-bg)", color: "var(--red)" }}>{err}</div>}

        {tab === "dashboard" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, color: "var(--navy)" }}>Admin Dashboard</h2>
              <span className="badge badge-blue">Ek Insurance Governance</span>
            </div>

            <div className="grid-4">
              <div className="card">
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Customers</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: "var(--navy)" }}>{kpis.customers}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Active Policies</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: "var(--primary)" }}>{kpis.active_policies}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Open Claims</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: "var(--amber)" }}>{kpis.open_claims}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Annual Premium</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: "var(--emerald)" }}>{formatINR(kpis.annual_premium)}</div>
              </div>
            </div>

            <div className="grid-2">
              {/* Bar Chart */}
              <div className="card">
                <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Policies Issued (Last 6 Months)</h3>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: 150, padding: "10px 8px 0" }}>
                  {months.map((m) => (
                    <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--navy)" }}>{m.count}</span>
                      <div
                        style={{
                          width: "100%",
                          maxWidth: 38,
                          height: `${Math.max(18, (m.count / maxMonthCount) * 105)}px`,
                          background: "linear-gradient(180deg, #1a64db 0%, #60a5fa 100%)",
                          borderRadius: "8px 8px 3px 3px",
                        }}
                      />
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{m.month}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Donut Chart */}
              <div className="card">
                <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Claims by Status ({kpis.total_claims} Total)</h3>
                <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                  <svg width="130" height="130" viewBox="0 0 42 42">
                    <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e2e8f0" strokeWidth="5" />
                    <circle
                      cx="21"
                      cy="21"
                      r="15.915"
                      fill="transparent"
                      stroke="#1a64db"
                      strokeWidth="5"
                      strokeDasharray={`${((statusMap["Eligibility check"] || 0) / totalClaims) * 100} 100`}
                      strokeDashoffset="25"
                    />
                    <circle
                      cx="21"
                      cy="21"
                      r="15.915"
                      fill="transparent"
                      stroke="#10b981"
                      strokeWidth="5"
                      strokeDasharray={`${((statusMap["Documents complete"] || 0) / totalClaims) * 100} 100`}
                      strokeDashoffset={25 - ((statusMap["Eligibility check"] || 0) / totalClaims) * 100}
                    />
                    <text x="21" y="21.5" textAnchor="middle" fontSize="6" fontWeight="800" fill="#0e2444">
                      {kpis.total_claims}
                    </text>
                    <text x="21" y="26.5" textAnchor="middle" fontSize="3.2" fill="#64748b">
                      Claims
                    </text>
                  </svg>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                    <div><span className="badge badge-blue">Intimated</span> <strong>{statusMap["Intimated"] || 0}</strong></div>
                    <div><span className="badge badge-green">Docs Complete</span> <strong>{statusMap["Documents complete"] || 0}</strong></div>
                    <div><span className="badge badge-amber">Eligibility Check</span> <strong>{statusMap["Eligibility check"] || 0}</strong></div>
                    <div><span className="badge badge-gray">Decided</span> <strong>{statusMap["Decided"] || 0}</strong></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Recent Activity</h3>
              <table className="table">
                <thead><tr><th>Activity</th><th>User</th><th>Time</th></tr></thead>
                <tbody>
                  {(overview?.recent_activity || []).slice(0, 6).map((act) => (
                    <tr key={act.id}>
                      <td>{act.activity}</td>
                      <td>{act.user}</td>
                      <td style={{ fontSize: 12, color: "var(--muted)" }}>{act.at.slice(0, 19).replace("T", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "plans" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px" }}>Plans & Products</h2>
            <table className="table">
              <thead>
                <tr><th>Plan</th><th>Insurer</th><th>Room Rent</th><th>Co-pay</th><th>PED Wait</th><th>Base Rates (5L / 10L / 20L)</th></tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong> <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{p.id}</div></td>
                    <td>{p.insurer}</td>
                    <td>{p.room_rent_rule}</td>
                    <td>{p.copay_pct}%</td>
                    <td>{p.ped_waiting_months} mo</td>
                    <td>
                      {p.bases.map((b) => (
                        <span key={b.id} className="badge badge-blue" style={{ marginRight: 6 }}>
                          {b.sum_insured / 100000}L: {formatINR(b.base_premium)}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "rating" && (
          <div className="card">
            <h2 style={{ margin: "0 0 6px" }}>Rating Engine Configuration</h2>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)" }}>
              Live family-type, age-band, add-on, discount, and tax multipliers used by the Python rating engine.
            </p>
            <table className="table">
              <thead><tr><th>Type</th><th>Key</th><th>Label</th><th>Current Value</th><th>Update</th></tr></thead>
              <tbody>
                {factors.map((f) => (
                  <tr key={f.id}>
                    <td><span className="badge badge-blue">{f.factor_type}</span></td>
                    <td><code>{f.key}</code></td>
                    <td>{f.label}</td>
                    <td><strong>{f.value}</strong></td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <input
                        className="input"
                        style={{ width: 100 }}
                        type="number"
                        step="0.01"
                        value={editingFactor[f.id] ?? f.value}
                        onChange={(e) => setEditingFactor({ ...editingFactor, [f.id]: e.target.value })}
                      />
                      <button className="btn btn-outline btn-sm" onClick={() => handleSaveFactor(f.id)}>
                        <Save size={13} /> Save
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "underwriting" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px" }}>Underwriting Rules (Enforced in Python Code)</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="card" style={{ background: "#f8fafc", boxShadow: "none" }}>
                <strong>1. Entry Age Limits:</strong> Adults 18–65 years; Children 91 days–25 years. Outside limits → <code>Declined</code>.
              </div>
              <div className="card" style={{ background: "#f8fafc", boxShadow: "none" }}>
                <strong>2. Sum Insured Medical Threshold:</strong> Cover above <code>₹20,00,000</code> requires pre-policy medical tests → <code>Referred</code> to Underwriter.
              </div>
              <div className="card" style={{ background: "#f8fafc", boxShadow: "none" }}>
                <strong>3. Serious Conditions (Last 5 Years):</strong> Cancer, Heart Disease, Kidney Disease, or HIV → <code>Referred</code> to Underwriter.
              </div>
              <div className="card" style={{ background: "#f8fafc", boxShadow: "none" }}>
                <strong>4. Standard Conditions:</strong> Hypertension or similar declared conditions → <code>Accepted</code> with standard waiting period and 0% loading.
              </div>
            </div>
          </div>
        )}

        {tab === "kb" && (
          <div className="grid-2" style={{ alignItems: "start" }}>
            <div className="card">
              <h3 style={{ margin: "0 0 12px" }}>Knowledge Base Documents ({kbDocs.length})</h3>
              <table className="table">
                <thead><tr><th>Document</th><th>Ver</th><th>Audience</th><th>Chunks</th><th></th></tr></thead>
                <tbody>
                  {kbDocs.map((d) => (
                    <tr key={d.id}>
                      <td>{d.title}</td>
                      <td><code>{d.version}</code>{d.superseded_on ? " (superseded)" : ""}</td>
                      <td><span className={`badge ${d.audience === "Staff" ? "badge-red" : "badge-green"}`}>{d.audience}</span></td>
                      <td>{d.chunk_count}</td>
                      <td>
                        <button className="btn btn-ghost btn-sm" onClick={() => handleReindex(d.id)}>
                          <RefreshCw size={12} /> Reindex
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form className="card" onSubmit={handleUploadKb}>
              <h3 style={{ margin: "0 0 12px" }}><Upload size={16} /> Upload & Index Document</h3>
              <div className="grid-2" style={{ gap: 10, marginBottom: 10 }}>
                <div><label className="label">Title</label><input className="input" value={kbForm.title} onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })} required /></div>
                <div><label className="label">Version</label><input className="input" value={kbForm.version} onChange={(e) => setKbForm({ ...kbForm, version: e.target.value })} required /></div>
              </div>
              <div className="grid-2" style={{ gap: 10, marginBottom: 10 }}>
                <div>
                  <label className="label">Type</label>
                  <select className="select" value={kbForm.doc_type} onChange={(e) => setKbForm({ ...kbForm, doc_type: e.target.value })}>
                    <option value="Policy wording">Policy wording</option>
                    <option value="Guide">Guide</option>
                    <option value="Procedure">Procedure</option>
                    <option value="Policy">Policy</option>
                  </select>
                </div>
                <div>
                  <label className="label">Audience</label>
                  <select className="select" value={kbForm.audience} onChange={(e) => setKbForm({ ...kbForm, audience: e.target.value })}>
                    <option value="Customer">Customer</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>
              </div>
              <div style={{ marginBottom: 12 }}>
                <label className="label">Markdown Content</label>
                <textarea className="textarea" rows={5} value={kbForm.content} onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })} required />
              </div>
              <button type="submit" className="btn btn-primary btn-sm">Upload & Embed Chunks</button>
            </form>
          </div>
        )}

        {tab === "users" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <form
              className="card"
              onSubmit={async (e) => {
                e.preventDefault();
                setMsg("");
                setErr("");
                try {
                  await apiFetch("/api/admin/users", {
                    method: "POST",
                    body: JSON.stringify(newUserForm),
                  });
                  setMsg(`Added ${newUserForm.email} with role ${newUserForm.role}. Ensure this user is also created in Firebase Authentication.`);
                  setNewUserForm({ email: "", full_name: "", mobile: "+919876543999", role: "claims_officer" });
                  loadAll();
                } catch (e2) {
                  setErr(e2.message);
                }
              }}
            >
              <h3 style={{ margin: "0 0 12px" }}>Provision Firebase Staff / Admin User</h3>
              <div className="grid-4" style={{ gap: 10, alignItems: "end" }}>
                <div>
                  <label className="label">Full Name</label>
                  <input className="input" value={newUserForm.full_name} onChange={(e) => setNewUserForm({ ...newUserForm, full_name: e.target.value })} placeholder="Staff Name" required />
                </div>
                <div>
                  <label className="label">Firebase Email ID</label>
                  <input className="input" type="email" value={newUserForm.email} onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })} placeholder="staff@ekinsurance.com" required />
                </div>
                <div>
                  <label className="label">Role</label>
                  <select className="select" value={newUserForm.role} onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}>
                    <option value="claims_officer">claims_officer</option>
                    <option value="senior_claims_manager">senior_claims_manager</option>
                    <option value="underwriter">underwriter</option>
                    <option value="admin">admin</option>
                    <option value="customer">customer</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-primary btn-sm" style={{ height: 42 }}>Add User</button>
              </div>
            </form>

            <div className="card">
              <h2 style={{ margin: "0 0 12px" }}>Users & Roles</h2>
              <table className="table">
                <thead><tr><th>Name</th><th>Email</th><th>Masked PAN</th><th>Role</th><th>Status</th></tr></thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.full_name}</strong></td>
                      <td>{u.email}</td>
                      <td><code>{u.pan_masked || "—"}</code></td>
                      <td>
                        <select
                          className="select"
                          style={{ width: "auto" }}
                          value={u.role}
                          onChange={(e) => handleUpdateRole(u.id, e.target.value, u.status)}
                        >
                          <option value="customer">customer</option>
                          <option value="claims_officer">claims_officer</option>
                          <option value="senior_claims_manager">senior_claims_manager</option>
                          <option value="underwriter">underwriter</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td>
                        <button
                          className={`btn btn-sm ${u.status === "active" ? "btn-outline" : "btn-danger"}`}
                          onClick={() => handleUpdateRole(u.id, u.role, u.status === "active" ? "inactive" : "active")}
                        >
                          {u.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "agents" && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ margin: 0 }}>AI Agents Governance (AI-C)</h2>
              <button className={`btn ${allPaused ? "btn-primary" : "btn-danger"}`} onClick={handleToggleKillSwitch}>
                <PauseCircle size={16} /> {allPaused ? "Resume All Agents" : "Pause All Agents (Kill Switch G8)"}
              </button>
            </div>
            <table className="table">
              <thead><tr><th>Agent</th><th>Tool</th><th>Reason</th><th>Status</th><th>Guardrail</th></tr></thead>
              <tbody>
                {(agentData?.actions || []).map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.agent}</strong></td>
                    <td><code>{a.tool}</code></td>
                    <td>{a.reason}</td>
                    <td><span className={`badge ${a.status === "blocked" ? "badge-red" : a.status === "proposed" ? "badge-amber" : "badge-green"}`}>{a.status}</span></td>
                    <td><code>{a.guardrail_ref}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "audit" && <AuditPanel scopeLabel="Audit & Observability — Full Platform" />}

        {tab === "settings" && (
          <div className="card">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <Flame size={20} color="#ea580c" />
              <h2 style={{ margin: 0 }}>Firebase Auth & Platform Settings</h2>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 0 }}>
              Connect your Firebase Authentication project for Admin, Claims Staff, and Customer SSO. Frontend status:{" "}
              <span className={`badge ${isFirebaseConfigured() ? "badge-green" : "badge-amber"}`}>
                {isFirebaseConfigured() ? "Firebase Auth Active" : "Firebase Not Configured"}
              </span>{" "}
              • Backend verification (<code>FIREBASE_PROJECT_ID</code>):{" "}
              <span className={`badge ${backendFb?.firebase_enabled ? "badge-green" : "badge-amber"}`}>
                {backendFb?.firebase_enabled ? `Active (${backendFb.project_id})` : "Set FIREBASE_PROJECT_ID in backend/.env"}
              </span>
            </p>

            <form onSubmit={handleSaveFirebaseCfg} className="grid-2" style={{ gap: 12, marginTop: 14 }}>
              <div><label className="label">Firebase API Key</label><input className="input" value={fbCfg.apiKey} onChange={(e) => setFbCfg({ ...fbCfg, apiKey: e.target.value })} placeholder="AIza..." /></div>
              <div><label className="label">Firebase Auth Domain</label><input className="input" value={fbCfg.authDomain} onChange={(e) => setFbCfg({ ...fbCfg, authDomain: e.target.value })} placeholder="your-app.firebaseapp.com" /></div>
              <div><label className="label">Firebase Project ID</label><input className="input" value={fbCfg.projectId} onChange={(e) => setFbCfg({ ...fbCfg, projectId: e.target.value })} placeholder="your-app-id" /></div>
              <div><label className="label">Firebase App ID</label><input className="input" value={fbCfg.appId} onChange={(e) => setFbCfg({ ...fbCfg, appId: e.target.value })} placeholder="1:123456:web:..." /></div>
              <div style={{ gridColumn: "1 / -1" }}>
                <button type="submit" className="btn btn-primary btn-sm">Save Firebase Web Config</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
