import { Headphones, PiggyBank, Zap, Building2 } from "lucide-react";
import { HeroFamily } from "./Illustrations";

export default function LandingQuotePage({ onStartQuickQuote }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        className="hero-banner"
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "42px 46px 0",
          background: "linear-gradient(180deg, #f3f7fd 0%, #ebf2fc 65%, #f7faff 100%)",
          border: "1px solid #dbe7f7",
          borderRadius: 22,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.08fr 0.92fr",
            gap: 36,
            alignItems: "center",
          }}
        >
          {/* Left Hero Copy + 2x2 Minimal Features */}
          <div>
            <h1
              className="hero-title"
              style={{
                fontSize: 40,
                lineHeight: 1.15,
                color: "#0f2544",
                margin: "0 0 28px",
                fontWeight: 800,
              }}
            >
              Secure Health Cover
              <br />
              from just <span style={{ color: "#194386" }}>₹15 Per Day!*</span>
            </h1>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "20px 28px",
                maxWidth: 470,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ color: "#1e4b99", display: "grid", placeItems: "center" }}>
                  <Headphones size={26} strokeWidth={1.8} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544" }}>24x7</div>
                  <div style={{ fontSize: 13, color: "#4b5e7a" }}>customer support</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ color: "#1e4b99", display: "grid", placeItems: "center" }}>
                  <PiggyBank size={26} strokeWidth={1.8} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544" }}>Save taxes</div>
                  <div style={{ fontSize: 13, color: "#4b5e7a" }}>up to ₹1 lakh</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ color: "#1e4b99", display: "grid", placeItems: "center" }}>
                  <Zap size={26} strokeWidth={1.8} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544" }}>Instant</div>
                  <div style={{ fontSize: 13, color: "#4b5e7a" }}>premium estimate</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ color: "#1e4b99", display: "grid", placeItems: "center" }}>
                  <Building2 size={26} strokeWidth={1.8} />
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#0f2544" }}>15,000+</div>
                  <div style={{ fontSize: 13, color: "#4b5e7a" }}>Cashless hospitals</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Floating Promo Card */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: 18,
              border: "1px solid #e1ebfa",
              boxShadow: "0 18px 42px rgba(15, 37, 68, 0.08)",
              padding: "30px 32px",
              textAlign: "center",
              maxWidth: 420,
              justifySelf: "center",
              width: "100%",
            }}
          >
            <h2
              style={{
                margin: "0 0 10px",
                fontSize: 20,
                fontWeight: 700,
                color: "#0f2544",
              }}
            >
              Health plan starting from ₹15/day
            </h2>
            <p
              style={{
                margin: "0 0 22px",
                fontSize: 13.5,
                color: "#4b5e7a",
                lineHeight: 1.5,
              }}
            >
              “Comprehensive care for you and your loved ones, covers every day.”
            </p>
            <button
              type="button"
              onClick={onStartQuickQuote}
              style={{
                width: "100%",
                border: "none",
                borderRadius: 999,
                padding: "13px 24px",
                fontSize: 15.5,
                fontWeight: 700,
                color: "#ffffff",
                cursor: "pointer",
                background: "linear-gradient(90deg, #1bc5e6 0%, #2463eb 100%)",
                boxShadow: "0 8px 20px rgba(36, 99, 235, 0.28)",
              }}
            >
              Buy now
            </button>
          </div>
        </div>

        {/* Full-width bottom park family illustration */}
        <div style={{ marginTop: 18, width: "100%", overflow: "hidden" }}>
          <HeroFamily style={{ width: "100%", maxWidth: "100%", display: "block", margin: "0 auto" }} />
        </div>
      </div>

      <div style={{ textAlign: "center", fontSize: 11.5, color: "#64748b" }}>
        *Illustrative starting rate. Plans, premiums, waiting periods and claims are governed by Ek Insurance policy wordings.
      </div>
    </div>
  );
}
