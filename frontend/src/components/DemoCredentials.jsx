import { KeyRound } from "lucide-react";
import { DEMO_ACCOUNTS } from "../utils/demoAccounts";

export default function DemoCredentials({ portal = "customer", onUse }) {
  const accounts = DEMO_ACCOUNTS[portal] || [];
  if (accounts.length === 0) return null;

  return (
    <div
      style={{
        marginTop: 14,
        border: "1px dashed #c7d6ef",
        background: "#f6f9ff",
        borderRadius: 10,
        padding: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <KeyRound size={14} color="#2261e2" />
        <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1b2a44" }}>Demo accounts</span>
        <span style={{ fontSize: 11, color: "#8a94a6" }}>synthetic data &middot; password Demo@1234</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {accounts.map((a) => (
          <button
            key={a.email}
            type="button"
            onClick={() => onUse(a.email, a.password)}
            style={{
              textAlign: "left",
              border: "1px solid #e3ebf7",
              background: "#fff",
              borderRadius: 8,
              padding: "7px 10px",
              cursor: "pointer",
              fontSize: 12.5,
              lineHeight: 1.35,
            }}
          >
            <div style={{ fontWeight: 600 }}>{a.label}</div>
            <div style={{ color: "#2261e2", wordBreak: "break-all" }}>{a.email}</div>
            {a.note && <div style={{ color: "#8a94a6", fontSize: 11.5 }}>{a.note}</div>}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 11, color: "#8a94a6", marginTop: 7 }}>
        Click an account to fill the form, then press Login.
      </div>
    </div>
  );
}
