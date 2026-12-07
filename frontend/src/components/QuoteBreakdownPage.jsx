import { useEffect, useState } from "react";
import { ArrowRight, BookmarkCheck, ShieldCheck } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { PremiumBreakdown } from "./Illustrations";

const ADDON_DEFS = [
  { code: "critical_illness", label: "Critical Illness Cover", price: 2300, desc: "Lump sum payout on covered critical diagnoses" },
  { code: "personal_accident", label: "Personal Accident Cover", price: 650, desc: "Accidental death & disability protection" },
  { code: "opd_cover", label: "OPD (Outpatient) Cover", price: 1400, desc: "Doctor consultations & diagnostic visits" },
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className="badge badge-blue">{selectedPlan.insurer}</span>
          <PremiumBreakdown className="spot-art-sm" style={{ float: "right", marginLeft: 16 }} />
          <h2 style={{ margin: "6px 0 2px", color: "var(--navy)" }}>Premium Breakdown — {selectedPlan.name}</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
            Cover: {formatCoverLabel(quoteParams.coverAmount)} • {quoteParams.members.length} member(s) (eldest{" "}
            {Math.max(...quoteParams.members.map((m) => m.age))}) • Calculated by Ek Insurance Rating Engine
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
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <h3 style={{ margin: "0 0 14px", color: "var(--navy)" }}>Transparent Rating Calculation</h3>
            <table className="table">
              <tbody>
                <tr>
                  <td>Base premium (from rating table)</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>{formatINR(breakdown.base_premium)}</td>
                </tr>
                <tr>
                  <td>Family factor ({breakdown.family_key.replaceAll("_", " ")})</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>× {breakdown.family_factor.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>Age-band factor (eldest {breakdown.eldest_age} yrs)</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>× {breakdown.age_factor.toFixed(2)}</td>
                </tr>
                <tr style={{ background: "#f8fafc" }}>
                  <td><strong>Plan premium (rounded half-up)</strong></td>
                  <td style={{ textAlign: "right", fontWeight: 800 }}>{formatINR(breakdown.plan_premium)}</td>
                </tr>
                <tr>
                  <td>Online purchase discount ({breakdown.discount_pct}%)</td>
                  <td style={{ textAlign: "right", color: "var(--emerald)", fontWeight: 700 }}>− {formatINR(breakdown.online_discount)}</td>
                </tr>
                <tr>
                  <td>Selected add-ons ({breakdown.addons.length})</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>+ {formatINR(breakdown.addons_total)}</td>
                </tr>
                <tr>
                  <td>Taxes ({breakdown.tax_pct}% configured)</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>{formatINR(breakdown.taxes)}</td>
                </tr>
                <tr style={{ background: "var(--primary-light)" }}>
                  <td><strong style={{ fontSize: 16 }}>Total Annual Payable</strong></td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 22, fontWeight: 800, color: "var(--primary)" }}>{formatINR(breakdown.total_payable)}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>Approx. {formatINR(breakdown.monthly_equivalent)} / month</div>
                  </td>
                </tr>
              </tbody>
            </table>

            {savedQuote && (
              <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: "var(--emerald-bg)", color: "#065f46", fontSize: 13 }}>
                <BookmarkCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Quote saved: <strong>{savedQuote.quote_ref}</strong> (valid until {savedQuote.valid_till})
              </div>
            )}
          </div>

          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0, color: "var(--navy)" }}>Add Optional Covers</h3>
            {ADDON_DEFS.map((ad) => {
              const checked = selectedAddons.includes(ad.code);
              return (
                <label
                  key={ad.code}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 14,
                    borderRadius: 12,
                    border: checked ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    background: checked ? "var(--primary-light)" : "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <input type="checkbox" checked={checked} onChange={() => toggleAddon(ad.code)} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{ad.label}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{ad.desc}</div>
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, color: "var(--navy)" }}>+{formatINR(ad.price)}/yr</div>
                </label>
              );
            })}

            <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
              {user && (
                <button type="button" className="btn btn-outline" onClick={handleSaveQuote}>
                  <BookmarkCheck size={16} /> Save Quote
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => onProceedProposal(breakdown, savedQuote)}
              >
                <ShieldCheck size={17} /> Proceed to Proposal <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
