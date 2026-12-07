import { useEffect, useState } from "react";
import { ArrowRight, BookmarkCheck } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";

const ADDON_DEFS = [
  { code: "critical_illness", label: "Critical Illness", price: 2300 },
  { code: "personal_accident", label: "Personal Accident", price: 650 },
  { code: "opd_cover", label: "OPD Cover", price: 1400 },
];

export default function QuoteBreakdownPage({
  selectedPlan,
  quoteParams,
  setQuoteParams,
  selectedAddons,
  setSelectedAddons,
  user,
  onProceedProposal,
  onBackToCompare,
}) {
  const [breakdown, setBreakdown] = useState(null);
  const [savedQuote, setSavedQuote] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!selectedPlan) return;
    setError("");
    apiFetch("/api/quotes/preview", {
      method: "POST",
      body: JSON.stringify({
        plan_id: selectedPlan.id,
        sum_insured: quoteParams.coverAmount,
        members: quoteParams.members,
        addons: selectedAddons,
        pin_code: quoteParams.pinCode,
      }),
    })
      .then(setBreakdown)
      .catch((err) => {
        setBreakdown(null);
        setError(err.message);
      });
  }, [selectedPlan, quoteParams, selectedAddons]);

  const toggleAddon = (code) => {
    setSelectedAddons((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  };

  const handleSaveQuote = async () => {
    try {
      const res = await apiFetch("/api/quotes", {
        method: "POST",
        body: JSON.stringify({
          plan_id: selectedPlan.id,
          sum_insured: quoteParams.coverAmount,
          members: quoteParams.members,
          addons: selectedAddons,
          pin_code: quoteParams.pinCode,
        }),
      });
      setSavedQuote(res);
    } catch (err) {
      setError(err.message);
    }
  };

  if (!selectedPlan) {
    return (
      <div className="card">
        <p>No plan selected yet.</p>
        <button className="btn btn-primary" onClick={onBackToCompare}>Browse Plans</button>
      </div>
    );
  }

  const adultsCount = quoteParams.members.filter((m) => m.relationship !== "child").length;
  const childCount = quoteParams.members.filter((m) => m.relationship === "child").length;

  return (
    <div style={{ maxWidth: 1020, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <button type="button" className="nav-btn" style={{ paddingLeft: 0, fontSize: 13 }} onClick={onBackToCompare}>
          ← Back to Compare Plans
        </button>
      </div>
      {/* Screen 6 Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0f2544" }}>
            Premium Breakdown – {selectedPlan.name}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#4b5e7a" }}>
            Cover: {formatCoverLabel(quoteParams.coverAmount)} • {adultsCount} Adult{adultsCount !== 1 ? "s" : ""}
            {childCount > 0 ? ` + ${childCount} Child${childCount > 1 ? "ren" : ""}` : ""}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {[500000, 1000000, 2000000].map((c) => (
            <button
              key={c}
              className={`btn btn-sm ${quoteParams.coverAmount === c ? "btn-primary" : "btn-outline"}`}
              onClick={() => setQuoteParams({ ...quoteParams, coverAmount: c })}
            >
              {formatCoverLabel(c)}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="card" style={{ borderColor: "var(--red)", color: "var(--red)" }}>{error}</div>}

      {breakdown && (
        <div style={{ display: "grid", gridTemplateColumns: "1.45fr 0.85fr", gap: 20, alignItems: "start" }}>
          {/* Left Breakdown Card matching Screen 6 */}
          <div className="card" style={{ padding: "22px 26px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 14.5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Base premium (from rating table)</span>
                <strong style={{ color: "#0f2544" }}>{formatINR(breakdown.base_premium)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Family factor ({breakdown.family_key.replaceAll("_", " ")})</span>
                <strong style={{ color: "#0f2544" }}>× {breakdown.family_factor.toFixed(2)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Age factor (eldest: {breakdown.eldest_age} years)</span>
                <strong style={{ color: "#0f2544" }}>× {breakdown.age_factor.toFixed(2)}</strong>
              </div>

              <div style={{ borderTop: "1px solid #e6eef9", margin: "4px 0" }} />

              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16 }}>
                <strong style={{ color: "#0f2544" }}>Plan premium</strong>
                <strong style={{ color: "#0f2544" }}>{formatINR(breakdown.plan_premium)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Online discount ({breakdown.discount_pct}%)</span>
                <strong style={{ color: "#dc2626" }}>− {formatINR(breakdown.online_discount)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Add-ons (selected)</span>
                <strong style={{ color: "#0f2544" }}>{formatINR(breakdown.addons_total)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#334155" }}>Taxes</span>
                <strong style={{ color: "#0f2544" }}>{formatINR(breakdown.taxes)}</strong>
              </div>

              <div style={{ borderTop: "1px solid #e6eef9", margin: "4px 0" }} />

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <strong style={{ fontSize: 18, color: "#0f2544" }}>Total annual premium</strong>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: "#059669" }}>{formatINR(breakdown.total_payable)}</div>
                  <div style={{ fontSize: 12.5, color: "#64748b" }}>Approx. {formatINR(breakdown.monthly_equivalent)} per month</div>
                </div>
              </div>
            </div>

            {savedQuote && (
              <div style={{ marginTop: 14, padding: 10, borderRadius: 10, background: "var(--emerald-bg)", color: "#065f46", fontSize: 13 }}>
                <BookmarkCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Saved Quote Reference: <strong>{savedQuote.quote_ref}</strong> (valid till {savedQuote.valid_till})
              </div>
            )}
          </div>

          {/* Right Add-ons Card + CTA */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="card" style={{ padding: "20px 22px" }}>
              <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "#0f2544" }}>Add optional covers</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {ADDON_DEFS.map((ad) => {
                  const checked = selectedAddons.includes(ad.code);
                  return (
                    <label
                      key={ad.code}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddon(ad.code)}
                        style={{ marginTop: 3 }}
                      />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#0f2544" }}>{ad.label}</div>
                        <div style={{ fontSize: 12.5, color: "#5b677a" }}>{formatINR(ad.price)} / year</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", padding: "12px 18px", fontSize: 15 }}
              onClick={() => onProceedProposal(breakdown, savedQuote)}
            >
              Proceed to Proposal <ArrowRight size={16} />
            </button>

            {user && (
              <button type="button" className="btn btn-outline btn-sm" onClick={handleSaveQuote}>
                <BookmarkCheck size={15} /> Save Quote for 7 Days
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
