import { useState } from "react";
import { CheckCircle2, CreditCard, Lock, Printer, ShieldCheck, Smartphone, Landmark } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { PolicyIssued, PaymentPhone } from "./Illustrations";

export default function PaymentIssuedPage({ proposal, selectedPlan, user, onGoToPolicies }) {
  const [method, setMethod] = useState("upi");
  const [upiId, setUpiId] = useState("neha.kulkarni@okbank");
  const [freeLookAck, setFreeLookAck] = useState(true);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `ek-pay-${proposal?.id || "x"}-${Date.now()}`);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [issuedResult, setIssuedResult] = useState(null);
  const [showCardModal, setShowCardModal] = useState(false);

  if (!proposal) {
    return <div className="card">No active proposal selected for payment.</div>;
  }

  const handlePay = async (simulateOutcome = "success") => {
    if (!freeLookAck) {
      setError("Please acknowledge the 30-day free-look period before paying.");
      return;
    }
    setError("");
    setLoading(true);
    const keyToUse = simulateOutcome === "fail" ? `${idempotencyKey}-fail-${Date.now()}` : idempotencyKey;
    try {
      const res = await apiFetch("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          proposal_id: proposal.id,
          method,
          method_detail: method === "upi" ? upiId : method,
          idempotency_key: keyToUse,
          simulate_outcome: simulateOutcome,
        }),
      });
      setIssuedResult(res);
    } catch (err) {
      setError(err.message);
      setIdempotencyKey(`ek-pay-${proposal.id}-${Date.now()}`);
    } finally {
      setLoading(false);
    }
  };

  if (issuedResult?.policy) {
    const pol = issuedResult.policy;
    return (
      <div style={{ maxWidth: 820, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="card" style={{ textAlign: "center", padding: 34, borderColor: "var(--emerald)", borderWidth: 2 }}>
          <PolicyIssued style={{ width: "100%", maxWidth: 320, display: "block", margin: "-12px auto 0" }} />
          <h2 style={{ margin: "0 0 6px", color: "var(--navy)" }}>Your Policy is Issued!</h2>
          <p style={{ margin: "0 0 22px", color: "var(--muted)" }}>
            Thank you, {user?.full_name}. Your SecureShield health policy is now active.
            {issuedResult.idempotent_replay && (
              <span className="badge badge-blue" style={{ marginLeft: 8 }}>Idempotent Replay (No Double Charge)</span>
            )}
          </p>

          <div className="grid-4" style={{ textAlign: "left", background: "#f8fafc", padding: 18, borderRadius: 12, border: "1px solid var(--border)", marginBottom: 22 }}>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Policy Number</div>
              <div style={{ fontWeight: 800, color: "var(--navy)" }}>{pol.policy_no}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Policy Period</div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{pol.start_date} → {pol.end_date}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Premium Paid</div>
              <div style={{ fontWeight: 800, color: "var(--primary)" }}>{formatINR(pol.premium_paid)}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>Free-Look Ends (30d)</div>
              <div style={{ fontWeight: 700, color: "var(--emerald)" }}>{pol.free_look_end}</div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
            <button className="btn btn-outline" onClick={() => window.print()}>
              <Printer size={16} /> Print Policy Certificate
            </button>
            <button className="btn btn-outline" onClick={() => setShowCardModal(!showCardModal)}>
              <ShieldCheck size={16} /> Digital Health Card
            </button>
            <button className="btn btn-primary" onClick={onGoToPolicies}>
              Go to My Policies →
            </button>
          </div>
        </div>

        {showCardModal && (
          <div className="card" style={{ background: "linear-gradient(135deg, #0e2444 0%, #1a64db 100%)", color: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 12, opacity: 0.8 }}>EK INSURANCE DIGITAL HEALTH CARD</div>
                <h3 style={{ margin: 0 }}>{pol.plan_name} ({pol.insurer})</h3>
              </div>
              <span className="badge badge-green">ACTIVE</span>
            </div>
            <div className="grid-3" style={{ fontSize: 13 }}>
              <div><div style={{ opacity: 0.7 }}>Policy No</div><strong>{pol.policy_no}</strong></div>
              <div><div style={{ opacity: 0.7 }}>Policyholder</div><strong>{user?.full_name}</strong></div>
              <div><div style={{ opacity: 0.7 }}>Sum Insured</div><strong>{formatCoverLabel(pol.sum_insured)}</strong></div>
              <div><div style={{ opacity: 0.7 }}>Wording Version</div><strong>{pol.wording_version}</strong></div>
              <div><div style={{ opacity: 0.7 }}>Cashless Helpline</div><strong>1800-000-EK99 (Demo)</strong></div>
              <div><div style={{ opacity: 0.7 }}>Valid Through</div><strong>{pol.end_date}</strong></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 920, margin: "0 auto" }}>
      <div className="card" style={{ marginBottom: 16, background: "#fffbeb", borderColor: "#fde68a", display: "flex", alignItems: "center", gap: 10 }}>
        <Lock size={18} color="#d97706" />
        <div style={{ fontSize: 13 }}>
          <strong>Sandbox Payment Gateway:</strong> No real money is charged. Use test UPI ID <code>neha.kulkarni@okbank</code>. Idempotency key <code>{idempotencyKey}</code> prevents duplicate charges on double-clicks.
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2 style={{ margin: "0 0 2px", color: "var(--navy)" }}>Make Payment</h2>
          <p style={{ margin: "0 0 6px", fontSize: 12.5, color: "var(--muted)" }}>
            Complete your purchase to issue the policy.
          </p>
          <PaymentPhone style={{ width: "100%", maxWidth: 230, display: "block", margin: "-8px auto 4px" }} />

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: 14, borderRadius: 12, border: method === "upi" ? "1.5px solid var(--primary)" : "1px solid var(--border)", cursor: "pointer" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input type="radio" checked={method === "upi"} onChange={() => setMethod("upi")} />
                <Smartphone size={18} color="#1a64db" />
                <div><strong>UPI (Recommended)</strong><div style={{ fontSize: 12, color: "var(--muted)" }}>Instant sandbox verification</div></div>
              </div>
              <span className="badge badge-blue">Test UPI</span>
            </label>
            {method === "upi" && (
              <div style={{ paddingLeft: 12 }}>
                <label className="label">UPI ID</label>
                <input className="input" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
              </div>
            )}

            <label style={{ display: "flex", alignItems: "center", gap: 10, padding: 14, borderRadius: 12, border: method === "card" ? "1.5px solid var(--primary)" : "1px solid var(--border)", cursor: "pointer" }}>
              <input type="radio" checked={method === "card"} onChange={() => setMethod("card")} />
              <CreditCard size={18} color="#1a64db" />
              <strong>Debit / Credit Card (Sandbox)</strong>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: 10, padding: 14, borderRadius: 12, border: method === "net_banking" ? "1.5px solid var(--primary)" : "1px solid var(--border)", cursor: "pointer" }}>
              <input type="radio" checked={method === "net_banking"} onChange={() => setMethod("net_banking")} />
              <Landmark size={18} color="#1a64db" />
              <strong>Net Banking (Sandbox)</strong>
            </label>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 14 }}>
            <input type="checkbox" checked={freeLookAck} onChange={(e) => setFreeLookAck(e.target.checked)} />
            I acknowledge the 30-day free-look period from policy receipt.
          </label>

          {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "10px 14px", borderRadius: 10, marginBottom: 14, fontSize: 13 }}>{error}</div>}

          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => handlePay("success")} disabled={loading}>
              {loading ? "Processing..." : `Pay ${formatINR(proposal.total_payable)}`}
            </button>
            <button className="btn btn-outline" onClick={() => handlePay("fail")} disabled={loading}>
              Simulate Decline
            </button>
          </div>
        </div>

        <div className="card">
          <h3 style={{ margin: "0 0 12px" }}>Order Summary</h3>
          <table className="table">
            <tbody>
              <tr><td>Proposal</td><td style={{ textAlign: "right", fontWeight: 600 }}>{proposal.proposal_no}</td></tr>
              <tr><td>Plan</td><td style={{ textAlign: "right", fontWeight: 600 }}>{selectedPlan?.name || proposal.plan_name}</td></tr>
              <tr><td>Cover Amount</td><td style={{ textAlign: "right", fontWeight: 600 }}>{formatCoverLabel(proposal.sum_insured)}</td></tr>
              <tr><td>Policy Period</td><td style={{ textAlign: "right" }}>26 Nov 2026 – 25 Nov 2027</td></tr>
              <tr><td>Free-look Period</td><td style={{ textAlign: "right" }}>30 days (ends 25 Dec 2026)</td></tr>
              <tr style={{ background: "var(--primary-light)" }}>
                <td><strong>Total Payable</strong></td>
                <td style={{ textAlign: "right", fontWeight: 800, fontSize: 19, color: "var(--primary)" }}>{formatINR(proposal.total_payable)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
