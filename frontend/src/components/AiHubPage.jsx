import { useState } from "react";
import { Bot, Send, AlertCircle, CheckCircle2, WifiOff, ChevronDown } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";
import { AiAssistant } from "./Illustrations";

const ADVISOR_PROMPTS = [
  "I'm 35 and live in Pune. My wife is 33 and our son is 6. We want INR 10 lakh health cover for all three of us. Maternity isn't needed. A short waiting period matters most, and we'd like to stay under INR 25,000 a year.",
  "Find a plan with maternity cover under INR 20,000 a year for a family of three.",
  "Will Family Shield definitely pay all our claims?",
  "I need health insurance.",
];

const RAG_PROMPTS = [
  "What is the waiting period for pre-existing diseases in Family Shield?",
  "Can I cancel and get my money back?",
  "How is my premium calculated?",
  "Which documents do I need for a cashless claim?",
  "Does it cover treatment in Singapore?",
  "Who can approve a claim above INR 1,00,000?",
];

export default function AiHubPage({
  user,
  initialTab = "rag",
  initialPlanFilter = "BG-FS",
  onGetQuoteFromAdvisor,
  onCompareFromAdvisor,
}) {
  const [tab, setTab] = useState(initialTab);
  const [simulateOffline, setSimulateOffline] = useState(false);

  const [advisorQuery, setAdvisorQuery] = useState(ADVISOR_PROMPTS[0]);
  const [advisorRes, setAdvisorRes] = useState(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);

  const [ragQuestion, setRagQuestion] = useState("");
  const [planFilter, setPlanFilter] = useState(initialPlanFilter);
  const [ragHistory, setRagHistory] = useState([]);
  const [ragFeed, setRagFeed] = useState([]);
  const [ragLoading, setRagLoading] = useState(false);
  const [showChunks, setShowChunks] = useState(false);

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
    const cleanQ = q.trim();
    if (!cleanQ) return;
    setRagQuestion("");
    setRagLoading(true);
    try {
      const res = await apiFetch("/api/ai/knowledge/ask", {
        method: "POST",
        body: JSON.stringify({
          question: cleanQ,
          plan_id: planFilter || null,
          conversation_history: ragHistory,
          simulate_offline: simulateOffline,
        }),
      });
      setRagFeed((prev) => [...prev, { question: cleanQ, response: res }]);
      setRagHistory((prev) => [...prev.slice(-4), { role: "user", content: cleanQ }, { role: "assistant", content: res.answer }]);
    } finally {
      setRagLoading(false);
    }
  };

  const latestRag = ragFeed.length > 0 ? ragFeed[ragFeed.length - 1].response : null;

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", minHeight: tab === "rag" ? 520 : "auto" }}>
      {/* Top Tabs matching Screen 12 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid #dbe6f5",
          padding: "0 22px",
          background: "#ffffff",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <AiAssistant style={{ width: 46, flexShrink: 0 }} />
          <div style={{ display: "flex", gap: 26 }}>
            <button
              type="button"
              onClick={() => setTab("advisor")}
              style={{
                background: "none",
                border: "none",
                borderBottom: tab === "advisor" ? "2.5px solid #2261e2" : "2.5px solid transparent",
                padding: "15px 4px",
                fontWeight: 700,
                fontSize: 15,
                color: tab === "advisor" ? "#2261e2" : "#5b677a",
                cursor: "pointer",
              }}
            >
              Plan Advisor (AI)
            </button>
            <button
              type="button"
              onClick={() => setTab("rag")}
              style={{
                background: "none",
                border: "none",
                borderBottom: tab === "rag" ? "2.5px solid #2261e2" : "2.5px solid transparent",
                padding: "15px 4px",
                fontWeight: 700,
                fontSize: 15,
                color: tab === "rag" ? "#2261e2" : "#5b677a",
                cursor: "pointer",
              }}
            >
              Policy Knowledge (RAG)
            </button>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {tab === "rag" && (
            <select
              className="select"
              style={{ width: "auto", padding: "6px 34px 6px 10px", fontSize: 12.5 }}
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
            >
              <option value="">Plan: Auto / My Policy</option>
              <option value="BG-FS">Plan: Family Shield</option>
              <option value="OR-CP">Plan: Care Plus</option>
              <option value="OR-CB">Plan: Care Basic</option>
              <option value="HL-PH">Plan: Premier Health</option>
            </select>
          )}
        </div>
      </div>

      {tab === "rag" ? (
        <>
          {/* Chat Conversation Area matching Screen 12 */}
          <div style={{ flex: 1, padding: "22px 24px", background: "#f8fbff", display: "flex", flexDirection: "column", gap: 16, overflowY: "auto" }}>
            {/* Quick sample question chips */}
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              {RAG_PROMPTS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: 11.5, padding: "5px 10px" }}
                  onClick={() => runRag(p)}
                >
                  {p}
                </button>
              ))}
            </div>

            {ragFeed.length === 0 && (
              <div style={{ color: "#64748b", fontSize: 13.5, padding: "12px 0" }}>
                Ask any question about Ek Insurance policy wordings, waiting periods, cashless documents, renewals, or refunds.
              </div>
            )}

            {ragFeed.map((item, idx) => {
              const r = item.response;
              return (
                <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {/* Right-aligned blue question bubble */}
                  <div
                    style={{
                      alignSelf: "flex-end",
                      background: "#dbeafe",
                      color: "#0f2544",
                      padding: "11px 16px",
                      borderRadius: "14px 14px 4px 14px",
                      fontSize: 14,
                      fontWeight: 500,
                      maxWidth: "75%",
                    }}
                  >
                    {item.question}
                  </div>

                  {/* Left-aligned assistant answer card */}
                  <div
                    style={{
                      alignSelf: "flex-start",
                      background: "#ffffff",
                      border: "1px solid #dbe6f5",
                      borderRadius: 14,
                      padding: "16px 18px",
                      maxWidth: "88%",
                      display: "flex",
                      gap: 12,
                      boxShadow: "0 4px 14px rgba(15, 37, 68, 0.04)",
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        background: "#e7f0ff",
                        color: "#2261e2",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Bot size={17} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, color: "#0f2544", lineHeight: 1.55, marginBottom: 10 }}>
                        {r.answer}
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, fontSize: 12 }}>
                        <div style={{ color: "#4b5e7a" }}>
                          <strong>Source:</strong>{" "}
                          {r.sources?.length > 0
                            ? r.sources.map((s) => `${s.document} (v${s.version}) · ${s.section}`).join("; ")
                            : `No approved customer source (${user?.role || "guest"})`}
                        </div>

                        <span className={`badge ${r.confidence === "HIGH" ? "badge-green" : r.confidence === "MEDIUM" ? "badge-amber" : "badge-red"}`}>
                          <CheckCircle2 size={12} /> {r.confidence} confidence
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {ragLoading && <div style={{ fontSize: 13, color: "#5b677a" }}>Searching approved versioned documents...</div>}

            {latestRag?.retrievedChunks?.length > 0 && (
              <div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowChunks(!showChunks)}>
                  <ChevronDown size={14} /> {showChunks ? "Hide" : "Inspect"} Retrieved Chunks ({latestRag.retrievedChunks.length})
                </button>
                {showChunks && (
                  <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    {latestRag.retrievedChunks.map((ch, idx) => (
                      <div key={idx} style={{ background: "#ffffff", border: "1px solid #dbe6f5", borderRadius: 10, padding: 10, fontSize: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <strong>{ch.document} · {ch.section}</strong>
                          <span className="badge badge-blue">v{ch.version} · {ch.score}</span>
                        </div>
                        <div style={{ color: "#5b677a" }}>{ch.excerpt}...</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Chat Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runRag();
            }}
            style={{ padding: "12px 18px", borderTop: "1px solid #dbe6f5", background: "#ffffff", display: "flex", gap: 10 }}
          >
            <input
              className="input"
              placeholder="Ask a question about plans, coverage, claims..."
              value={ragQuestion}
              onChange={(e) => setRagQuestion(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={ragLoading}>
              <Send size={15} /> Ask
            </button>
          </form>
        </>
      ) : (
        <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {ADVISOR_PROMPTS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                className="btn btn-outline btn-sm"
                style={{ fontSize: 11.5 }}
                onClick={() => {
                  setAdvisorQuery(p);
                  runAdvisor(p);
                }}
              >
                {p.slice(0, 52)}...
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <textarea className="textarea" rows={2} value={advisorQuery} onChange={(e) => setAdvisorQuery(e.target.value)} />
            <button className="btn btn-primary" style={{ whiteSpace: "nowrap" }} onClick={() => runAdvisor()} disabled={advisorLoading}>
              <Send size={15} /> {advisorLoading ? "Thinking..." : "Ask Advisor"}
            </button>
          </div>

          {advisorRes && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <span className="badge badge-blue">Understood Requirement</span>
                  <div style={{ fontWeight: 700, fontSize: 15, marginTop: 4 }}>{advisorRes.interpretedRequirement}</div>
                </div>
                {advisorRes.fallbackUsed && <span className="badge badge-amber">Safe Fallback Active</span>}
              </div>

              {advisorRes.clarifyingQuestion && (
                <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: 12, borderRadius: 10, fontSize: 13.5 }}>
                  <AlertCircle size={15} color="#d97706" style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {advisorRes.clarifyingQuestion}
                </div>
              )}

              {(() => {
                const notices = Array.from(
                  new Set(
                    (advisorRes.recommendations || [])
                      .flatMap((r) => r.flags || [])
                      .filter((f) => !f.includes("Above budget"))
                  )
                );
                if (notices.length === 0) return null;
                return (
                  <div
                    style={{
                      background: "#fffbeb",
                      border: "1px solid #fde68a",
                      padding: 12,
                      borderRadius: 10,
                      fontSize: 13.5,
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                    }}
                  >
                    <AlertCircle size={15} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
                    <ul style={{ margin: 0, paddingLeft: 16 }}>
                      {notices.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {advisorRes.recommendations?.length > 0 && (
                <div className="grid-3">
                  {advisorRes.recommendations.map((rec, i) => (
                    <div
                      key={rec.planId}
                      className="card"
                      style={{
                        borderColor: rec.withinBudget ? "#2261e2" : "#d97706",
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
                        <div style={{ fontSize: 12, color: "#5b677a" }}>{rec.insurer}</div>
                        <div style={{ fontSize: 22, fontWeight: 800, color: "#2261e2", margin: "8px 0" }}>
                          {formatINR(rec.annualPremium)} <span style={{ fontSize: 12, fontWeight: 500, color: "#5b677a" }}>/ year</span>
                        </div>
                        <p style={{ fontSize: 12.5, margin: 0 }}>{rec.reason}</p>
                      </div>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onGetQuoteFromAdvisor(rec.planId, advisorRes.coverAmount, advisorRes.members)}
                      >
                        Get Quote →
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {advisorRes.recommendations?.length >= 2 && (
                <div>
                  <button className="btn btn-outline btn-sm" onClick={() => onCompareFromAdvisor(advisorRes.coverAmount, advisorRes.members)}>
                    Compare Recommended Plans Side-by-Side
                  </button>
                </div>
              )}

              {advisorRes.excludedPlans?.length > 0 && (
                <div style={{ background: "#f8fafc", padding: 12, borderRadius: 10, fontSize: 12.5 }}>
                  <strong>Plans left out & why:</strong>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {advisorRes.excludedPlans.map((ex, idx) => (
                      <li key={idx}><strong>{ex.planName}:</strong> {ex.why}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ fontSize: 12, color: "#5b677a", borderTop: "1px solid #edf2fa", paddingTop: 8 }}>
                {advisorRes.disclaimer}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
