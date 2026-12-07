import { useEffect, useState } from "react";
import { Check, Star, ArrowRight, SlidersHorizontal } from "lucide-react";
import { apiFetch, formatCoverLabel, formatINR } from "../utils/api";
import { ComparePlans } from "./Illustrations";

export default function ComparePlansPage({ quoteParams, setQuoteParams, onSelectPlan }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [compareIds, setCompareIds] = useState(["BG-FS", "OR-CP", "HL-PH"]);
  const [showFilters, setShowFilters] = useState(false);
  const [showCompareTable, setShowCompareTable] = useState(false);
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

  const adultsCount = quoteParams.members.filter((m) => m.relationship !== "child").length;
  const childCount = quoteParams.members.filter((m) => m.relationship === "child").length;
  const comparedPlans = plans.filter((p) => compareIds.includes(p.id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Screen 5 Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <ComparePlans style={{ width: 64, flexShrink: 0 }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0f2544" }}>Compare Health Plans</h1>
            <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#4b5e7a" }}>
              Showing {plans.length} plans for {adultsCount} Adult{adultsCount !== 1 ? "s" : ""}
              {childCount > 0 ? ` + ${childCount} Child${childCount > 1 ? "ren" : ""}` : ""} • Cover:{" "}
              <strong>{formatCoverLabel(quoteParams.coverAmount)}</strong> • PIN: {quoteParams.pinCode}
            </p>
          </div>
        </div>

        <button className="btn btn-outline btn-sm" onClick={() => setShowFilters(!showFilters)}>
          <SlidersHorizontal size={15} /> Filters
        </button>
      </div>

      {showFilters && (
        <div className="card" style={{ padding: 14, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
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
      )}

      {/* 4-Column Plan Grid matching Screen 5 */}
      {loading ? (
        <div className="card">Calculating premiums from rating engine...</div>
      ) : (
        <div className="grid-4" style={{ alignItems: "stretch" }}>
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="card"
              style={{
                padding: 0,
                overflow: "visible",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                borderColor: plan.is_popular ? "#2261e2" : "#dbe6f5",
                borderWidth: plan.is_popular ? 2 : 1,
                position: "relative",
              }}
            >
              {plan.is_popular && (
                <span
                  className="badge"
                  style={{
                    position: "absolute",
                    top: -12,
                    right: 14,
                    background: "#fef3c7",
                    color: "#b45309",
                    border: "1px solid #fcd34d",
                  }}
                >
                  <Star size={11} fill="#f59e0b" color="#f59e0b" /> Popular
                </span>
              )}

              <div>
                <div
                  style={{
                    padding: "18px 18px 14px",
                    background: plan.is_popular ? "linear-gradient(180deg, #e7f0ff 0%, #f5f9ff 100%)" : "#ffffff",
                    borderRadius: "13px 13px 0 0",
                    textAlign: "center",
                    borderBottom: "1px solid #edf2fa",
                  }}
                >
                  <h3 style={{ margin: "0 0 2px", fontSize: 17, fontWeight: 700, color: "#0f2544" }}>{plan.name}</h3>
                  <div style={{ fontSize: 12, color: "#5b677a", marginBottom: 12 }}>{plan.insurer}</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: plan.is_popular ? "#2261e2" : "#0f2544" }}>
                    {formatINR(plan.pricing.plan_premium)}
                    <span style={{ fontSize: 13, fontWeight: 500, color: "#5b677a" }}> / year</span>
                  </div>
                </div>

                <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 9, fontSize: 13, color: "#334155" }}>
                  <div>Room rent: <strong>{plan.room_rent_rule}</strong></div>
                  <div>Co-pay: <strong>{plan.copay_pct > 0 ? `${plan.copay_pct}%` : "None"}</strong></div>
                  <div>Waiting period: <strong>{plan.ped_waiting_months / 12} year{plan.ped_waiting_months > 12 ? "s" : ""}</strong></div>
                </div>
              </div>

              <div style={{ padding: "0 18px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#334155", cursor: "pointer" }}>
                  <input type="checkbox" checked={compareIds.includes(plan.id)} onChange={() => toggleCompare(plan.id)} />
                  Compare
                </label>
                <button className="btn btn-outline btn-sm" onClick={() => onSelectPlan(plan)}>
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom-right Compare Selected button matching Screen 5 */}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          className="btn btn-primary"
          onClick={() => setShowCompareTable(!showCompareTable)}
          disabled={comparedPlans.length === 0}
        >
          Compare Selected ({comparedPlans.length}) <ArrowRight size={15} />
        </button>
      </div>

      {showCompareTable && comparedPlans.length > 0 && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0 }}>Side-by-Side Feature Comparison ({comparedPlans.length} plans)</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowCompareTable(false)}>Close</button>
          </div>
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
                <tr><td>Room rent</td>{comparedPlans.map((p) => <td key={p.id}>{p.room_rent_rule}</td>)}</tr>
                <tr><td>Co-payment</td>{comparedPlans.map((p) => <td key={p.id}>{p.copay_pct > 0 ? `${p.copay_pct}%` : "None"}</td>)}</tr>
                <tr><td>Waiting period</td>{comparedPlans.map((p) => <td key={p.id}>{p.ped_waiting_months / 12} year(s)</td>)}</tr>
                <tr><td>Restoration</td>{comparedPlans.map((p) => <td key={p.id}>{p.restoration}</td>)}</tr>
                <tr><td>Maternity</td>{comparedPlans.map((p) => <td key={p.id}>{p.maternity_cover}</td>)}</tr>
                <tr><td>Cashless hospitals</td>{comparedPlans.map((p) => <td key={p.id}>{p.cashless_hospitals.toLocaleString("en-IN")}</td>)}</tr>
                <tr><td>Claim settlement ratio</td>{comparedPlans.map((p) => <td key={p.id}>{p.claim_settlement_ratio}%</td>)}</tr>
                <tr>
                  <td></td>
                  {comparedPlans.map((p) => (
                    <td key={p.id}>
                      <button className="btn btn-primary btn-sm" onClick={() => onSelectPlan(p)}>
                        <Check size={14} /> Select {p.name}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
