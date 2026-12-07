import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck, Bot, Search, RefreshCw, ChevronLeft, ChevronRight,
  EyeOff, Ban, Clock, FileClock,
} from "lucide-react";
import { apiFetch } from "../utils/api";

const PAGE = 20;

/** Friendly labels for the identifier kinds the privacy boundary strips. */
const REDACTION_LABEL = {
  pan: "PAN", aadhaar: "Aadhaar", card: "Card number", bank_account: "Bank account",
  passport: "Passport", gstin: "GSTIN", mobile: "Mobile", email: "Email",
  upi_vpa: "UPI ID", ifsc: "IFSC", dob: "Date of birth", person_name: "Name",
};

const CONF_BADGE = { HIGH: "badge-green", MEDIUM: "badge-amber", LOW: "badge-red" };

function Stat({ icon: Icon, label, value, tone = "#1a64db", sub }) {
  return (
    <div className="soft-panel" style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span className="trust-ico" style={{ background: "#fff", color: tone }}>
        <Icon size={18} />
      </span>
      <div>
        <div style={{ fontSize: 21, fontWeight: 800, color: "var(--navy)", lineHeight: 1.1 }}>{value}</div>
        <div style={{ fontSize: 11.5, color: "var(--muted)", fontWeight: 600 }}>{label}</div>
        {sub && <div style={{ fontSize: 10.5, color: "var(--muted)" }}>{sub}</div>}
      </div>
    </div>
  );
}

/**
 * Audit & observability console, shared by Admin and Claims staff.
 * The backend scopes rows by role, so this component is the same for both.
 */
export default function AuditPanel({ scopeLabel = "Audit & Observability" }) {
  const [view, setView] = useState("activity");
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [onlyBlocked, setOnlyBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      let url;
      if (view === "activity") {
        const params = new URLSearchParams({ limit: PAGE, offset });
        if (search) params.set("q", search);
        url = `/api/audit/logs?${params}`;
      } else if (view === "ai") {
        const params = new URLSearchParams({ limit: PAGE, offset });
        if (module) params.set("module", module);
        if (onlyBlocked) params.set("only_blocked", "true");
        url = `/api/audit/ai-interactions?${params}`;
      } else {
        url = `/api/audit/agent-actions?limit=${PAGE}&offset=${offset}`;
      }
      const [data, sum] = await Promise.all([apiFetch(url), apiFetch("/api/audit/summary")]);
      setRows(data.logs || data.interactions || data.actions || []);
      setTotal(data.total || 0);
      setSummary(sum);
    } catch (e) {
      setErr(e.message || "Could not load the audit trail.");
    } finally {
      setLoading(false);
    }
  }, [view, offset, search, module, onlyBlocked]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setOffset(0); }, [view, module, onlyBlocked, search]);

  const page = Math.floor(offset / PAGE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, color: "var(--navy)" }}>{scopeLabel}</h2>
            <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--muted)" }}>
              Append-only trail. Every AI request is recorded with its masked input, sources, confidence and latency.
            </p>
          </div>
          <button className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} /> {loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        {summary && (
          <div className="grid-4" style={{ gap: 12 }}>
            <Stat icon={FileClock} label="Audit events" value={summary.audit_events} />
            <Stat icon={Bot} label="AI requests" value={summary.ai_requests}
                  sub={`AI-A ${summary.ai_by_module?.["AI-A"] ?? 0} · AI-B ${summary.ai_by_module?.["AI-B"] ?? 0}`} />
            <Stat icon={EyeOff} label="Requests redacted" value={summary.redacted_requests} tone="#7c3aed"
                  sub="Personal data removed before the model" />
            <Stat icon={Ban} label="Blocked by guard" value={summary.ai_blocked} tone="#dc2626"
                  sub="Injection or privacy refusal" />
          </div>
        )}

        {summary && Object.keys(summary.redactions_by_kind || {}).length > 0 && (
          <div className="soft-panel" style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--navy)", marginBottom: 8 }}>
              <ShieldCheck size={13} style={{ verticalAlign: -2 }} /> Privacy boundary — identifiers stripped before any model call
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              {Object.entries(summary.redactions_by_kind).map(([k, n]) => (
                <span key={k} className="badge badge-blue">{REDACTION_LABEL[k] || k} × {n}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          {[["activity", "Activity log"], ["ai", "AI requests"], ["agents", "Agent trail (AI-C)"]].map(([id, label]) => (
            <button key={id} className={`chip ${view === id ? "on" : ""}`} onClick={() => setView(id)}>{label}</button>
          ))}

          <div style={{ flex: 1 }} />

          {view === "activity" && (
            <form onSubmit={(e) => { e.preventDefault(); setSearch(q); }} style={{ display: "flex", gap: 6 }}>
              <input className="input" style={{ width: 210 }} placeholder="Search action, entity, details…"
                     value={q} onChange={(e) => setQ(e.target.value)} />
              <button className="btn btn-outline btn-sm" type="submit"><Search size={14} /></button>
            </form>
          )}

          {view === "ai" && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select className="select" style={{ width: 130 }} value={module} onChange={(e) => setModule(e.target.value)}>
                <option value="">All modules</option>
                <option value="AI-A">AI-A advisor</option>
                <option value="AI-B">AI-B knowledge</option>
              </select>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: "var(--muted)", whiteSpace: "nowrap" }}>
                <input type="checkbox" checked={onlyBlocked} onChange={(e) => setOnlyBlocked(e.target.checked)} />
                Blocked only
              </label>
            </div>
          )}
        </div>

        {err && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 12px", borderRadius: 10, fontSize: 13, marginBottom: 12 }}>{err}</div>}

        {!err && rows.length === 0 && !loading && (
          <p style={{ color: "var(--muted)", fontSize: 13.5, margin: "8px 0" }}>Nothing recorded yet for this view.</p>
        )}

        {view === "activity" && rows.length > 0 && (
          <table className="table">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>{l.at.slice(0, 19).replace("T", " ")}</td>
                  <td style={{ fontSize: 12.5 }}>{l.actor}</td>
                  <td><span className="badge badge-blue">{l.action}</span></td>
                  <td style={{ fontSize: 12.5 }}>{l.entity} <code>{l.entity_id}</code></td>
                  <td style={{ fontSize: 12.5 }}>{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === "ai" && rows.length > 0 && (
          <table className="table">
            <thead><tr><th>Time</th><th>Module</th><th>Masked input</th><th>Privacy</th><th>Sources</th><th>Conf.</th><th>Latency</th></tr></thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} style={i.blocked_reason ? { background: "var(--red-bg)" } : undefined}>
                  <td style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>{i.at.slice(0, 19).replace("T", " ")}</td>
                  <td><span className="badge badge-gray">{i.module}</span></td>
                  <td style={{ fontSize: 12.5, maxWidth: 320 }}>
                    {i.question_masked}
                    {i.blocked_reason && (
                      <div style={{ marginTop: 4 }}>
                        <span className="badge badge-red"><Ban size={11} /> Blocked: {i.blocked_reason.split(":")[0]}</span>
                      </div>
                    )}
                  </td>
                  <td>
                    {i.redactions?.length ? (
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {i.redactions.map((r) => (
                          <span key={r} className="badge badge-blue" style={{ fontSize: 10 }}>{REDACTION_LABEL[r] || r}</span>
                        ))}
                      </div>
                    ) : <span style={{ fontSize: 11.5, color: "var(--muted)" }}>—</span>}
                  </td>
                  <td style={{ fontSize: 11.5 }}>
                    {(i.sources || []).slice(0, 2).map((s, n) => (
                      <div key={n}>{typeof s === "string" ? s : `${s.document} (v${s.version})`}</div>
                    ))}
                  </td>
                  <td>{i.confidence && <span className={`badge ${CONF_BADGE[i.confidence] || "badge-gray"}`}>{i.confidence}</span>}</td>
                  <td style={{ fontSize: 12, whiteSpace: "nowrap" }}><Clock size={11} /> {i.latency_ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === "agents" && rows.length > 0 && (
          <table className="table">
            <thead><tr><th>Agent</th><th>Tool</th><th>Claim</th><th>Reason</th><th>Proposed</th><th>Status</th><th>Approver</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontSize: 12.5, fontWeight: 600 }}>{a.agent}</td>
                  <td style={{ fontSize: 12 }}><code>{a.tool}</code></td>
                  <td style={{ fontSize: 12.5 }}>{a.claim_no || "—"}</td>
                  <td style={{ fontSize: 12, maxWidth: 340 }}>
                    {a.reason}
                    {a.guardrail_ref && <span className="badge badge-red" style={{ marginLeft: 6 }}>{a.guardrail_ref}</span>}
                  </td>
                  <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                    {a.proposed_amount != null ? `₹${a.proposed_amount.toLocaleString("en-IN")}` : "—"}
                    {a.confidence != null && <div style={{ fontSize: 10.5, color: "var(--muted)" }}>conf {a.confidence}</div>}
                  </td>
                  <td>
                    <span className={`badge ${a.status === "approved" || a.status === "executed" ? "badge-green"
                      : a.status === "blocked" ? "badge-red"
                      : a.status === "proposed" ? "badge-amber" : "badge-gray"}`}>{a.status}</span>
                    {a.required_authority && <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 3 }}>{a.required_authority}</div>}
                  </td>
                  <td style={{ fontSize: 11.5 }}>{a.approver || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {total > PAGE && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
            <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Page {page} of {pages} · {total} records</span>
            <button className="btn btn-ghost btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
              <ChevronLeft size={14} /> Prev
            </button>
            <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setOffset(offset + PAGE)}>
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
