import { useState } from "react";
import { Bot, X, Send, MessageSquare } from "lucide-react";
import { apiFetch, formatINR } from "../utils/api";

export default function FloatingChatbot({ onGetQuoteFromAdvisor }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("advisor"); // advisor (AI-A) or knowledge (AI-B)
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Namaste! I am the Ek Insurance AI Chatbot. Switch between Plan Advisor (AI-A) for personalized plan recommendations or Policy Q&A (AI-B) for grounded policy wording answers.",
    },
  ]);

  const sendMessage = async (textOverride = null) => {
    const q = (textOverride ?? input).trim();
    if (!q || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);

    try {
      if (mode === "advisor") {
        const res = await apiFetch("/api/ai/advisor", {
          method: "POST",
          body: JSON.stringify({ query: q }),
        });
        setMessages((prev) => [...prev, { role: "assistant", type: "advisor", data: res }]);
      } else {
        const res = await apiFetch("/api/ai/knowledge/ask", {
          method: "POST",
          body: JSON.stringify({ question: q }),
        });
        setMessages((prev) => [...prev, { role: "assistant", type: "rag", data: res }]);
      }
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", text: `Fallback: ${err.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button className="chat-fab" onClick={() => setOpen(!open)} aria-label="Open Ek Insurance AI Chatbot">
        <MessageSquare size={18} />
        Ek Insurance AI Chat
      </button>

      {open && (
        <div className="chat-drawer">
          <div style={{ background: "linear-gradient(135deg, #0e2444 0%, #1a64db 100%)", color: "#fff", padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <Bot size={20} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Ek Insurance AI Chatbot</div>
                <div style={{ fontSize: 11, opacity: 0.85 }}>Grounded • Rating Engine Verified</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer" }}>
              <X size={18} />
            </button>
          </div>

          <div style={{ display: "flex", gap: 6, padding: "8px 12px", borderBottom: "1px solid var(--border)", background: "#f8fafc" }}>
            <button className={`btn btn-sm ${mode === "advisor" ? "btn-primary" : "btn-ghost"}`} style={{ flex: 1 }} onClick={() => setMode("advisor")}>
              Plan Advisor (AI-A)
            </button>
            <button className={`btn btn-sm ${mode === "knowledge" ? "btn-primary" : "btn-ghost"}`} style={{ flex: 1 }} onClick={() => setMode("knowledge")}>
              Policy Q&A (AI-B)
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            {messages.map((m, idx) => (
              <div
                key={idx}
                style={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "88%",
                  background: m.role === "user" ? "var(--primary)" : "#f1f5f9",
                  color: m.role === "user" ? "#fff" : "var(--text)",
                  padding: "10px 12px",
                  borderRadius: 12,
                  fontSize: 13,
                }}
              >
                {m.text && <div>{m.text}</div>}
                {m.type === "advisor" && m.data && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ fontWeight: 700 }}>{m.data.interpretedRequirement}</div>
                    {m.data.clarifyingQuestion && <div>{m.data.clarifyingQuestion}</div>}
                    {m.data.recommendations?.map((r) => (
                      <div key={r.planId} style={{ background: "#fff", padding: 8, borderRadius: 8, border: "1px solid var(--border)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                          <span>{r.planName}</span>
                          <span style={{ color: "var(--primary)" }}>{formatINR(r.annualPremium)}/yr</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--muted)", margin: "3px 0 6px" }}>{r.reason}</div>
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ width: "100%", padding: "4px 8px", fontSize: 11.5 }}
                          onClick={() => {
                            onGetQuoteFromAdvisor(r.planId, m.data.coverAmount, m.data.members);
                            setOpen(false);
                          }}
                        >
                          Select & Quote
                        </button>
                      </div>
                    ))}
                    <div style={{ fontSize: 10.5, color: "var(--muted)" }}>{m.data.disclaimer}</div>
                  </div>
                )}
                {m.type === "rag" && m.data && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className={`badge ${m.data.confidence === "HIGH" ? "badge-green" : "badge-amber"}`}>
                        {m.data.confidence}
                      </span>
                    </div>
                    <div>{m.data.answer}</div>
                    {m.data.sources?.length > 0 && (
                      <div style={{ fontSize: 11, color: "var(--primary-dark)", background: "#e7f0ff", padding: "5px 8px", borderRadius: 6 }}>
                        Source: {m.data.sources.map((s) => `${s.document} (${s.section}, v${s.version})`).join("; ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {loading && <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Ek Insurance AI is thinking...</div>}
          </div>

          <div style={{ padding: "6px 12px", display: "flex", gap: 6, overflowX: "auto", borderTop: "1px solid var(--border)" }}>
            {mode === "advisor" ? (
              <button className="btn btn-ghost btn-sm" style={{ whiteSpace: "nowrap", fontSize: 11 }} onClick={() => sendMessage("Family of 3 (35, 33, 6), Pune, 10 lakh, short waiting period, under 25000")}>
                35/33/6 Pune ₹10L
              </button>
            ) : (
              <>
                <button className="btn btn-ghost btn-sm" style={{ whiteSpace: "nowrap", fontSize: 11 }} onClick={() => sendMessage("What is the waiting period for existing conditions?")}>
                  Waiting period?
                </button>
                <button className="btn btn-ghost btn-sm" style={{ whiteSpace: "nowrap", fontSize: 11 }} onClick={() => sendMessage("Can I cancel and get my money back?")}>
                  Free-look refund?
                </button>
              </>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            style={{ padding: 10, borderTop: "1px solid var(--border)", display: "flex", gap: 8 }}
          >
            <input
              className="input"
              placeholder={mode === "advisor" ? "Describe family, ages, cover & budget..." : "Ask about wording, claims, refunds..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
