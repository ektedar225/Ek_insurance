import { useEffect, useState } from "react";
import { Check, Star, ArrowRight, SlidersHorizontal } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { ComparePlans } from "./Illustrations";

export default function ComparePlansPage({ quoteParams, setQuoteParams, onSelectPlan }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [compareIds, setCompareIds] = useState(["OR-CP", "BG-FS", "HL-PH"]);
  const [showCompareTable, setShowCompareTable] = useState(true);
  const [filters, setFilters] = useState({ no_copay: false, maternity: false, sort_by: "recommended" });

  const membersParam = quoteParams.members.map((m) => `${m.relationship}:${m.age}`).join(",");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      members: membersParam,
      cover: String(quoteParams.coverAmount),
      pin: quoteParams.pinCode,
      no_copay: String(filters.no_copay),
      maternity: String(filters.maternity),
      sort_by: filters.sort_by,
    });
    apiFetch(`/api/plans?${params.toString()}`)
      .then((data) => {
        if (active) setPlans(data.plans || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [membersParam, quoteParams.coverAmount, quoteParams.pinCode, filters]);

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedPlans = plans.filter((p) => compareIds.includes(p.id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
        <ComparePlans className="spot-art-sm" />
        <div>
          <h2 style={{ margin: 0, color: "var(--navy)" }}>Compare Health Plans</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--muted)" }}>
            Showing {plans.length} plans for {quoteParams.members.length} member(s) (ages{" "}
            {quoteParams.members.map((m) => m.age).join(", ")}) • Cover{" "}
            <strong>{formatCoverLabel(quoteParams.coverAmount)}</strong> • PIN {quoteParams.pinCode}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 6 }}>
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
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}>
            <input type="checkbox" checked={filters.no_copay} onChange={(e) => setFilters({ ...filters, no_copay: e.target.checked })} />
            No co-payment
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}>
            <input type="checkbox" checked={filters.maternity} onChange={(e) => setFilters({ ...filters, maternity: e.target.checked })} />
            Maternity
          </label>
          <select className="select" style={{ width: "auto" }} value={filters.sort_by} onChange={(e) => setFilters({ ...filters, sort_by: e.target.value })}>
            <option value="recommended">Sort: Premium Low → High</option>
            <option value="wait_asc">Sort: Shortest Waiting Period</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card">Calculating premiums from rating engine...</div>
      ) : (
        <div className="grid-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="card"
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                borderColor: plan.is_popular ? "var(--primary)" : "var(--border)",
                borderWidth: plan.is_popular ? 2 : 1,
                position: "relative",
              }}
            >
              <div>
                {plan.is_popular && (
                  <span className="badge badge-blue" style={{ position: "absolute", top: -11, right: 16 }}>
                    <Star size={11} /> Popular
                  </span>
                )}
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>{plan.insurer}</div>
                <h3 style={{ margin: "2px 0 8px", fontSize: 19, color: "var(--navy)" }}>{plan.name}</h3>

                <div style={{ fontSize: 28, fontWeight: 800, color: "var(--primary)", marginBottom: 12 }}>
                  {formatINR(plan.pricing.plan_premium)}
                  <span style={{ fontSize: 13, fontWeight: 500, color: "var(--muted)" }}> / year</span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 13, marginBottom: 14 }}>
                  <div>Room rent: <strong>{plan.room_rent_rule}</strong></div>
                  <div>
                    Co-pay:{" "}
                    {plan.copay_pct > 0 ? (
                      <span className="badge badge-amber">{plan.copay_pct}% co-pay</span>
                    ) : (
                      <span className="badge badge-green">None (0%)</span>
                    )}
                  </div>
                  <div>
                    Existing condition wait:{" "}
                    <span className={`badge ${plan.ped_waiting_months <= 24 ? "badge-green" : "badge-gray"}`}>
                      {plan.ped_waiting_months / 12} year(s)
                    </span>
                  </div>
                  <div>Restoration: <strong>{plan.restoration}</strong></div>
                  <div>Hospitals: <strong>{plan.cashless_hospitals.toLocaleString("en-IN")}</strong> • CSR <strong>{plan.claim_settlement_ratio}%</strong></div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--muted)", cursor: "pointer" }}>
                  <input type="checkbox" checked={compareIds.includes(plan.id)} onChange={() => toggleCompare(plan.id)} />
                  Compare side-by-side
                </label>
                <button className="btn btn-primary" onClick={() => onSelectPlan(plan)}>
                  Select & View Breakdown <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Side-by-side comparison table */}
      {comparedPlans.length > 0 && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <SlidersHorizontal size={18} color="#1a64db" /> Side-by-Side Comparison ({comparedPlans.length} selected)
            </h3>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowCompareTable(!showCompareTable)}>
              {showCompareTable ? "Hide" : "Show"}
            </button>
          </div>

          {showCompareTable && (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    {comparedPlans.map((p) => (
                      <th key={p.id}>{p.name} ({p.insurer})</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Annual Premium</strong></td>
                    {comparedPlans.map((p) => (
                      <td key={p.id}><strong style={{ color: "var(--primary)", fontSize: 15 }}>{formatINR(p.pricing.plan_premium)}</strong></td>
                    ))}
                  </tr>
                  <tr>
                    <td>Room rent limit</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.room_rent_rule}</td>)}
                  </tr>
                  <tr>
                    <td>Co-payment</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.copay_pct > 0 ? `${p.copay_pct}%` : "None"}</td>)}
                  </tr>
                  <tr>
                    <td>Pre-existing disease waiting period</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.ped_waiting_months / 12} year(s) ({p.ped_waiting_months} months)</td>)}
                  </tr>
                  <tr>
                    <td>Sum insured restoration</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.restoration}</td>)}
                  </tr>
                  <tr>
                    <td>Maternity cover</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.maternity_cover}</td>)}
                  </tr>
                  <tr>
                    <td>Cashless hospitals</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.cashless_hospitals.toLocaleString("en-IN")}</td>)}
                  </tr>
                  <tr>
                    <td>Claim settlement ratio</td>
                    {comparedPlans.map((p) => <td key={p.id}>{p.claim_settlement_ratio}%</td>)}
                  </tr>
                  <tr>
                    <td></td>
                    {comparedPlans.map((p) => (
                      <td key={p.id}>
                        <button className="btn btn-outline btn-sm" onClick={() => onSelectPlan(p)}>
                          <Check size={14} /> Choose {p.name}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
