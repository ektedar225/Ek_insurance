import { useState } from "react";
import { CheckCircle2, CreditCard, Lock, Printer, ShieldCheck, Smartphone, Landmark, ArrowRight } from "lucide-react";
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

  /* Screen 9: Your Policy is Issued! */
  if (issuedResult?.policy) {
    const pol = issuedResult.policy;
    return (
      <div style={{ maxWidth: 1020, margin: "12px auto", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "grid", gridTemplateColumns: "0.72fr 1.28fr", gap: 28, alignItems: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <PolicyIssued style={{ width: "100%", maxWidth: 300 }} />
          </div>

          <div className="card" style={{ padding: "28px 30px", textAlign: "center" }}>
            <div style={{ width: 54, height: 54, borderRadius: "50%", background: "#eafaf1", color: "#10b981", display: "grid", placeItems: "center", margin: "0 auto 12px" }}>
              <CheckCircle2 size={34} />
            </div>
            <h1 style={{ margin: "0 0 6px", fontSize: 28, fontWeight: 800, color: "#0f2544" }}>Your Policy is Issued!</h1>
            <p style={{ margin: "0 0 20px", fontSize: 14, color: "#4b5e7a" }}>
              Thank you, {user?.full_name?.split(" ")[0] || "Neha"}. Your health insurance policy is now active.
              {issuedResult.idempotent_replay && (
                <span className="badge badge-blue" style={{ marginLeft: 8 }}>Idempotent Replay</span>
              )}
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.1fr 1.2fr 0.85fr 1fr",
                gap: 10,
                background: "#f3f7fd",
                border: "1px solid #dce7f7",
                borderRadius: 12,
                padding: "14px 16px",
                marginBottom: 20,
                textAlign: "left",
              }}
            >
              <div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Policy Number</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f2544" }}>{pol.policy_no}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Policy Period</div>
                <div style={{ fontWeight: 700, fontSize: 13, color: "#0f2544" }}>{pol.start_date} – {pol.end_date}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Premium Paid</div>
                <div style={{ fontWeight: 800, fontSize: 14, color: "#0f2544" }}>{formatINR(pol.premium_paid)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Free-look Ends</div>
                <div style={{ fontWeight: 700, fontSize: 13, color: "#059669" }}>{pol.free_look_end} (30 days)</div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
              <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                <Printer size={15} /> Download Policy (PDF)
              </button>
              <button className="btn btn-outline btn-sm" onClick={() => setShowCardModal(!showCardModal)}>
                <ShieldCheck size={15} /> View Policy Details
              </button>
              <button className="btn btn-primary btn-sm" onClick={onGoToPolicies}>
                Go to My Policies
              </button>
            </div>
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

  /* Screen 8: Make Payment (3-column matching blueprint) */
  return (
    <div style={{ maxWidth: 1040, margin: "8px auto" }}>
      <div style={{ marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0f2544" }}>Make Payment</h1>
        <p style={{ margin: "3px 0 0", fontSize: 13.5, color: "#4b5e7a" }}>
          Complete your purchase to issue the policy.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "0.75fr 1.15fr 0.95fr", gap: 20, alignItems: "start" }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <PaymentPhone style={{ width: "100%", maxWidth: 240 }} />
        </div>

        {/* Center Payment Method Card */}
        <div className="card" style={{ padding: "20px 22px" }}>
          <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "#0f2544" }}>Payment Method</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "13px 14px",
                borderRadius: 12,
                border: method === "upi" ? "1.5px solid #2261e2" : "1px solid #dbe6f5",
                background: method === "upi" ? "#f4f8ff" : "#fff",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <input type="radio" checked={method === "upi"} onChange={() => setMethod("upi")} />
                <Smartphone size={17} color="#1a64db" />
                <strong style={{ fontSize: 13.5 }}>UPI (Recommended)</strong>
              </div>
              <span style={{ fontSize: 11, color: "#5b677a", fontWeight: 600 }}>GPay · PhonePe · Paytm</span>
            </label>

            {method === "upi" && (
              <div style={{ paddingLeft: 6 }}>
                <label className="label">Test UPI ID</label>
                <input className="input" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
              </div>
            )}

            <label
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "13px 14px",
                borderRadius: 12,
                border: method === "card" ? "1.5px solid #2261e2" : "1px solid #dbe6f5",
                background: method === "card" ? "#f4f8ff" : "#fff",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <input type="radio" checked={method === "card"} onChange={() => setMethod("card")} />
                <CreditCard size={17} color="#1a64db" />
                <strong style={{ fontSize: 13.5 }}>Debit / Credit Card</strong>
              </div>
              <span style={{ fontSize: 11, color: "#5b677a", fontWeight: 700 }}>VISA · MC</span>
            </label>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "13px 14px",
                borderRadius: 12,
                border: method === "net_banking" ? "1.5px solid #2261e2" : "1px solid #dbe6f5",
                background: method === "net_banking" ? "#f4f8ff" : "#fff",
                cursor: "pointer",
              }}
            >
              <input type="radio" checked={method === "net_banking"} onChange={() => setMethod("net_banking")} />
              <Landmark size={17} color="#1a64db" />
              <strong style={{ fontSize: 13.5 }}>Net Banking</strong>
            </label>
          </div>
        </div>

        {/* Right Order Summary + Pay CTA */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="card" style={{ padding: "20px 22px" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "#0f2544" }}>Order Summary</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Plan</span><strong>{selectedPlan?.name || proposal.plan_name}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Cover Amount</span><strong>{formatCoverLabel(proposal.sum_insured)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Policy Period</span><span>26 Nov 2026 – 25 Nov 2027</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Taxes</span><strong>₹0</strong>
              </div>
              <div style={{ borderTop: "1px solid #e6eef9", paddingTop: 10, display: "flex", justifyContent: "space-between", fontSize: 16 }}>
                <strong>Total Payable</strong>
                <strong style={{ color: "#0f2544" }}>{formatINR(proposal.total_payable)}</strong>
              </div>
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#4b5e7a" }}>
            <input type="checkbox" checked={freeLookAck} onChange={(e) => setFreeLookAck(e.target.checked)} />
            Sandbox payment only — no real money will be charged.
          </label>

          {error && <div style={{ background: "var(--red-bg)", color: "var(--red)", padding: "9px 12px", borderRadius: 10, fontSize: 12.5 }}>{error}</div>}

          <button className="btn btn-primary" style={{ width: "100%", padding: "12px 18px", fontSize: 15 }} onClick={() => handlePay("success")} disabled={loading}>
            {loading ? "Processing..." : `Pay ${formatINR(proposal.total_payable)}`} <ArrowRight size={16} />
          </button>

          <button className="btn btn-ghost btn-sm" onClick={() => handlePay("fail")} disabled={loading}>
            <Lock size={13} /> Simulate Payment Decline
          </button>
        </div>
      </div>
    </div>
  );
}
