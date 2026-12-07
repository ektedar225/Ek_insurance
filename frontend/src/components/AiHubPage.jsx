import { useState } from "react";
import { Bot, BookOpen, Send, AlertCircle, Sparkles, WifiOff } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";
import { AiAssistant } from "./Illustrations";

const ADVISOR_PROMPTS = [
  "I'm 35 and live in Pune. My wife is 33 and our son is 6. We want INR 10 lakh health cover for all three of us. Maternity isn't needed. A short waiting period matters most, and we'd like to stay under INR 25,000 a year.",
  "Find a plan with maternity cover under INR 20,000 a year for a family of three.",
  "Will Family Shield definitely pay all our claims?",
  "I need health insurance.",
];

const RAG_PROMPTS = [
  "What is the waiting period for existing conditions on my plan?",
  "Can I cancel and get my money back?",
  "How is my premium calculated?",
  "Which documents do I need for a cashless claim?",
  "Does it cover treatment in Singapore?",
  "Who can approve a claim above INR 1,00,000?",
];

export default function AiHubPage({
  user,
  initialTab = "advisor",
  initialPlanFilter = "BG-FS",
  onGetQuoteFromAdvisor,
  onCompareFromAdvisor,
}) {
  const [tab, setTab] = useState(initialTab);
  const [simulateOffline, setSimulateOffline] = useState(false);

  // AI-A state
  const [advisorQuery, setAdvisorQuery] = useState(ADVISOR_PROMPTS[0]);
  const [advisorRes, setAdvisorRes] = useState(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);

  // AI-B state
  const [ragQuestion, setRagQuestion] = useState(RAG_PROMPTS[0]);
  const [planFilter, setPlanFilter] = useState(initialPlanFilter);
  const [ragHistory, setRagHistory] = useState([]);
  const [ragRes, setRagRes] = useState(null);
  const [ragLoading, setRagLoading] = useState(false);

  const runAdvisor = async (q = advisorQuery) => {
    setAdvisorLoading(true);
    try {
      const res = await apiFetch("/api/ai/advisor", {
        method: "POST",
        body: JSON.stringify({ query: q, simulate_offline: simulateOffline }),
      });
      setAdvisorRes(res);
    } finally {
      setAdvisorLoading(false);
    }
  };

  const runRag = async (q = ragQuestion) => {
    setRagLoading(true);
    try {
      const res = await apiFetch("/api/ai/knowledge/ask", {
        method: "POST",
        body: JSON.stringify({
          question: q,
          plan_id: planFilter || null,
          conversation_history: ragHistory,
          simulate_offline: simulateOffline,
        }),
      });
      setRagRes(res);
      setRagHistory((prev) => [...prev.slice(-4), { role: "user", content: q }, { role: "assistant", content: res.answer }]);
    } finally {
      setRagLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <AiAssistant className="spot-art-sm" />
        <div style={{ display: "flex", gap: 8 }}>
          <button className={`btn ${tab === "advisor" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("advisor")}>
            <Bot size={17} /> Plan Advisor (AI-A)
          </button>
          <button className={`btn ${tab === "rag" ? "btn-primary" : "btn-outline"}`} onClick={() => setTab("rag")}>
            <BookOpen size={17} /> Policy Knowledge (RAG • AI-B)
          </button>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: simulateOffline ? "var(--red)" : "var(--muted)", cursor: "pointer" }}>
          <input type="checkbox" checked={simulateOffline} onChange={(e) => setSimulateOffline(e.target.checked)} />
          <WifiOff size={15} /> Simulate AI Service Offline / Fallback
        </label>
      </div>

      {tab === "advisor" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ margin: "0 0 8px", color: "var(--navy)" }}>AI Plan Advisor — Describe Your Family & Priorities</h3>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--muted)" }}>
              Returns structured JSON recommendations with every premium calculated by the Python rating engine (never guessed by the AI).
            </p>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {ADVISOR_PROMPTS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setAdvisorQuery(p);
                    runAdvisor(p);
                  }}
                >
                  <Sparkles size={13} /> Sample {idx + 1}: {p.slice(0, 42)}...
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <textarea className="textarea" rows={2} value={advisorQuery} onChange={(e) => setAdvisorQuery(e.target.value)} />
              <button className="btn btn-primary" onClick={() => runAdvisor()} disabled={advisorLoading}>
                <Send size={16} /> {advisorLoading ? "Thinking..." : "Ask Advisor"}
              </button>
            </div>
          </div>

          {advisorRes && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <span className="badge badge-blue">Understood Requirement</span>
                  <div style={{ fontWeight: 700, fontSize: 15, marginTop: 4 }}>{advisorRes.interpretedRequirement}</div>
                </div>
                {advisorRes.fallbackUsed && <span className="badge badge-amber">Safe Fallback Active</span>}
              </div>

              {advisorRes.clarifyingQuestion && (
                <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: 14, borderRadius: 12, fontSize: 14 }}>
                  <AlertCircle size={16} color="#d97706" style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {advisorRes.clarifyingQuestion}
                </div>
              )}

              {advisorRes.recommendations?.length > 0 && (
                <div className="grid-3">
                  {advisorRes.recommendations.map((rec, i) => (
                    <div
                      key={rec.planId}
                      className="card"
                      style={{
                        borderColor: rec.withinBudget ? "var(--primary)" : "var(--amber)",
                        background: rec.withinBudget ? "#ffffff" : "#fffcf5",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span className="badge badge-blue">Rank #{i + 1}</span>
                          {rec.withinBudget ? (
                            <span className="badge badge-green">Within Budget</span>
                          ) : (
                            <span className="badge badge-amber">{rec.flags.find((f) => f.includes("Above budget")) || "Above budget"}</span>
                          )}
                        </div>
                        <h4 style={{ margin: "8px 0 2px", fontSize: 17 }}>{rec.planName}</h4>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>{rec.insurer}</div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: "var(--primary)", margin: "10px 0" }}>
                          {formatINR(rec.annualPremium)} <span style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)" }}>/ year</span>
                        </div>
                        <p style={{ fontSize: 13, margin: 0, color: "var(--text)" }}>{rec.reason}</p>
                      </div>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onGetQuoteFromAdvisor(rec.planId, advisorRes.coverAmount, advisorRes.members)}
                      >
                        Get Quote for {rec.planName} →
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {advisorRes.recommendations?.length >= 2 && (
                <div>
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => onCompareFromAdvisor(advisorRes.coverAmount, advisorRes.members)}
                  >
                    Compare Recommended Plans Side-by-Side
                  </button>
                </div>
              )}

              {advisorRes.excludedPlans?.length > 0 && (
                <div style={{ background: "#f8fafc", padding: 12, borderRadius: 10, fontSize: 13 }}>
                  <strong>Plans left out & why:</strong>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {advisorRes.excludedPlans.map((ex, idx) => (
                      <li key={idx}><strong>{ex.planName}:</strong> {ex.why}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ fontSize: 12, color: "var(--muted)", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                {advisorRes.disclaimer}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, color: "var(--navy)" }}>Ask SecureShield — Grounded Policy Knowledge (RAG)</h3>
                <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  Answers strictly from approved, versioned SecureShield documents. Respects policy start-date wording & role access control.
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)", fontWeight: 600 }}>Plan Filter:</span>
                <select className="select" style={{ width: "auto" }} value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
                  <option value="">Auto-detect / My Policy</option>
                  <option value="BG-FS">Family Shield</option>
                  <option value="OR-CP">Care Plus</option>
                  <option value="OR-CB">Care Basic</option>
                  <option value="HL-PH">Premier Health</option>
                </select>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {RAG_PROMPTS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setRagQuestion(p);
                    runRag(p);
                  }}
                >
                  {p}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <input className="input" value={ragQuestion} onChange={(e) => setRagQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runRag()} />
              <button className="btn btn-primary" onClick={() => runRag()} disabled={ragLoading}>
                <Send size={16} /> {ragLoading ? "Searching KB..." : "Ask Knowledge AI"}
              </button>
            </div>
          </div>

          {ragRes && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span className={`badge ${ragRes.confidence === "HIGH" ? "badge-green" : ragRes.confidence === "MEDIUM" ? "badge-amber" : "badge-red"}`}>
                    Confidence: {ragRes.confidence}
                  </span>
                  {ragRes.followUpRequired && <span className="badge badge-amber">Follow-up / Customer Care Recommended</span>}
                </div>

                <p style={{ fontSize: 15, lineHeight: 1.6, margin: "0 0 14px" }}>{ragRes.answer}</p>

                {ragRes.sources?.length > 0 ? (
                  <div style={{ background: "#f0f5ff", padding: 12, borderRadius: 10, fontSize: 13 }}>
                    <strong>Sources Cited:</strong>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      {ragRes.sources.map((s, idx) => (
                        <li key={idx}>
                          <strong>{s.document}</strong> — Section: <em>{s.section}</em> (Version <code>{s.version}</code>)
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div style={{ background: "#f8fafc", padding: 12, borderRadius: 10, fontSize: 13, color: "var(--muted)" }}>
                    No approved sources matched above confidence threshold for user role ({user?.role || "guest"}).
                  </div>
                )}

                <div style={{ marginTop: 10, fontSize: 12, color: "var(--muted)" }}>
                  Filters applied: audience <code>{(ragRes.appliedFilters?.audience || []).join(", ")}</code> • wording date{" "}
                  <code>{ragRes.appliedFilters?.wording_date || "current"}</code>
                  {ragRes.appliedFilters?.policy_no ? ` • policy ${ragRes.appliedFilters.policy_no}` : ""}
                </div>
              </div>

              <div className="card">
                <h4 style={{ margin: "0 0 10px" }}>Retrieved Document Chunks</h4>
                {ragRes.retrievedChunks?.length === 0 ? (
                  <p style={{ fontSize: 13, color: "var(--muted)" }}>No chunks passed metadata & similarity thresholds.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {ragRes.retrievedChunks.map((ch, idx) => (
                      <div key={idx} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border)", background: "#f8fafc", fontSize: 12.5 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <strong>{ch.document} • {ch.section}</strong>
                          <span className="badge badge-blue">v{ch.version} • Score {ch.score}</span>
                        </div>
                        <div style={{ color: "var(--muted)" }}>{ch.excerpt}...</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
