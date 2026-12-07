/**
 * Ek Insurance — flat "cartoon" illustration library.
 * Hand-authored inline SVG: no external assets, no network, no licence issues.
 * Shared palette so every scene reads as one family.
 */

const C = {
  ink: "#0e2444",
  blue: "#1a64db",
  blueDeep: "#124bb0",
  blueSoft: "#bed6ff",
  blueWash: "#e7f0ff",
  teal: "#0ea5a4",
  tealSoft: "#c7f0ef",
  green: "#10b981",
  greenWash: "#d9f7ea",
  amber: "#f5a524",
  skin: "#f6c9a8",
  skinDeep: "#e0a079",
  hair: "#3d2b1f",
  hairAlt: "#6b4423",
  white: "#ffffff",
  paper: "#f4f8ff",
  line: "#9fb6d8",
};

/* ---------- shared bits ---------- */

function Blob({ cx = 250, cy = 150, rx = 220, ry = 120, fill = C.blueWash, opacity = 1 }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} opacity={opacity} />;
}

/** One cartoon person: round head, simple body, no facial detail beyond eyes + smile. */
function Person({ x = 0, y = 0, scale = 1, skin = C.skin, hair = C.hair, shirt = C.blue, hairStyle = "short" }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* legs */}
      <rect x="-13" y="54" width="10" height="34" rx="5" fill={C.ink} />
      <rect x="3" y="54" width="10" height="34" rx="5" fill={C.ink} />
      {/* body */}
      <path d="M-20 18 Q0 10 20 18 L24 58 Q0 64 -24 58 Z" fill={shirt} />
      {/* arms (arm + hand rotate as one piece) */}
      <g transform="rotate(-9 -25 24)">
        <rect x="-29.5" y="20" width="9" height="32" rx="4.5" fill={shirt} />
        <circle cx="-25" cy="54" r="5.2" fill={skin} />
      </g>
      <g transform="rotate(9 25 24)">
        <rect x="20.5" y="20" width="9" height="32" rx="4.5" fill={shirt} />
        <circle cx="25" cy="54" r="5.2" fill={skin} />
      </g>
      {/* neck + head */}
      <rect x="-5" y="6" width="10" height="10" fill={skin} />
      <circle cx="0" cy="-6" r="17" fill={skin} />
      {/* hair */}
      {hairStyle === "short" && <path d="M-17 -8 Q-16 -26 0 -26 Q16 -26 17 -8 Q10 -18 0 -17 Q-10 -18 -17 -8 Z" fill={hair} />}
      {hairStyle === "long" && (
        <>
          <path d="M-18 -4 Q-20 -28 0 -28 Q20 -28 18 -4 Q14 -18 0 -18 Q-14 -18 -18 -4 Z" fill={hair} />
          <path d="M-18 -6 Q-23 10 -18 20 L-13 18 Q-16 6 -14 -4 Z" fill={hair} />
          <path d="M18 -6 Q23 10 18 20 L13 18 Q16 6 14 -4 Z" fill={hair} />
        </>
      )}
      {hairStyle === "bun" && (
        <>
          <circle cx="0" cy="-24" r="7" fill={hair} />
          <path d="M-17 -6 Q-16 -24 0 -24 Q16 -24 17 -6 Q10 -16 0 -15 Q-10 -16 -17 -6 Z" fill={hair} />
        </>
      )}
      {/* face */}
      <circle cx="-6" cy="-7" r="1.9" fill={C.ink} />
      <circle cx="6" cy="-7" r="1.9" fill={C.ink} />
      <path d="M-5 0 Q0 4 5 0" stroke={C.ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A floating shield mark used across scenes. */
function ShieldMark({ x = 0, y = 0, s = 1, tone = C.blue, glyph = "check" }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -34 L28 -22 V4 Q28 26 0 38 Q-28 26 -28 4 V-22 Z" fill={tone} />
      <path d="M0 -34 L28 -22 V4 Q28 26 0 38 Z" fill="#000" opacity="0.1" />
      {glyph === "check" && <path d="M-11 2 L-3 11 L12 -8" stroke={C.white} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
      {glyph === "cross" && <path d="M-9 -9 L9 9 M9 -9 L-9 9" stroke={C.white} strokeWidth="5" strokeLinecap="round" />}
      {glyph === "heart" && <path d="M0 14 C-16 2 -14 -12 -5 -12 C-1 -12 0 -9 0 -8 C0 -9 1 -12 5 -12 C14 -12 16 2 0 14 Z" fill={C.white} />}
      {glyph === "rupee" && (
        <text x="0" y="12" textAnchor="middle" fontSize="30" fontWeight="800" fill={C.white} fontFamily="Inter, sans-serif">
          ₹
        </text>
      )}
    </g>
  );
}

/* ---------- 1. Hero: family + city skyline ---------- */

export function HeroFamily({ className = "", style }) {
  return (
    <svg viewBox="0 0 520 300" className={className} style={style} role="img" aria-label="A family protected by Ek Insurance health cover">
      <Blob cx={260} cy={185} rx={245} ry={105} fill={C.blueWash} />
      {/* skyline */}
      <g opacity="0.55">
        <rect x="18" y="128" width="46" height="110" rx="4" fill={C.blueSoft} />
        <rect x="70" y="98" width="38" height="140" rx="4" fill="#d6e6ff" />
        <rect x="114" y="140" width="34" height="98" rx="4" fill={C.blueSoft} />
        <rect x="392" y="116" width="42" height="122" rx="4" fill="#d6e6ff" />
        <rect x="440" y="146" width="44" height="92" rx="4" fill={C.blueSoft} />
        {[0, 1, 2, 3].map((r) =>
          [0, 1].map((c) => (
            <rect key={`a${r}${c}`} x={28 + c * 18} y={140 + r * 22} width="10" height="12" rx="2" fill={C.white} opacity="0.85" />
          ))
        )}
        {[0, 1, 2, 3, 4].map((r) =>
          [0, 1].map((c) => (
            <rect key={`b${r}${c}`} x={78 + c * 16} y={110 + r * 22} width="9" height="12" rx="2" fill={C.white} opacity="0.85" />
          ))
        )}
        {[0, 1, 2, 3].map((r) =>
          [0, 1].map((c) => (
            <rect key={`c${r}${c}`} x={400 + c * 17} y={128 + r * 22} width="10" height="12" rx="2" fill={C.white} opacity="0.85" />
          ))
        )}
      </g>
      {/* ground */}
      <path d="M0 238 H520" stroke={C.blueSoft} strokeWidth="3" />
      {/* protective arc, behind the family */}
      <path d="M112 236 Q262 40 412 236" stroke={C.blue} strokeWidth="3" strokeDasharray="10 10" fill="none" opacity="0.4" />
      <ShieldMark x={262} y={74} s={0.95} tone={C.blue} glyph="heart" />
      {/* family */}
      <Person x={176} y={150} scale={1.05} shirt={C.blue} hairStyle="short" />
      <Person x={246} y={152} scale={1.0} shirt={C.teal} hair={C.hairAlt} hairStyle="long" />
      <Person x={310} y={182} scale={0.62} shirt={C.amber} hair={C.hairAlt} hairStyle="short" />
      <Person x={354} y={188} scale={0.52} shirt="#8b5cf6" hairStyle="bun" />
      {/* sparkles */}
      <circle cx="150" cy="106" r="4" fill={C.teal} opacity="0.7" />
      <circle cx="372" cy="94" r="5" fill={C.amber} opacity="0.8" />
      <circle cx="418" cy="160" r="3.5" fill={C.blue} opacity="0.6" />
    </svg>
  );
}

/* ---------- 2. Quick quote: shield + family ---------- */

export function QuoteShieldFamily({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Get a quick quote for your family">
      <Blob cx={180} cy={168} rx={168} ry={112} fill={C.blueWash} />
      <ShieldMark x={180} y={118} s={2.3} tone={C.blue} glyph="heart" />
      <Person x={92} y={186} scale={0.78} shirt={C.teal} hairStyle="short" />
      <Person x={268} y={188} scale={0.74} shirt="#8b5cf6" hair={C.hairAlt} hairStyle="long" />
      <Person x={140} y={214} scale={0.5} shirt={C.amber} hairStyle="bun" />
      <Person x={222} y={216} scale={0.46} shirt={C.green} hair={C.hairAlt} hairStyle="short" />
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 3. Registration & KYC form ---------- */

export function RegisterDesk({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Create your account with KYC">
      <Blob cx={180} cy={170} rx={165} ry={115} fill={C.blueWash} />
      {/* form card */}
      <rect x="196" y="74" width="132" height="152" rx="12" fill={C.white} stroke={C.blueSoft} strokeWidth="2.5" />
      <rect x="212" y="94" width="58" height="8" rx="4" fill={C.blue} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="212" y={116 + i * 26} width="100" height="13" rx="6.5" fill={C.paper} stroke={C.blueSoft} strokeWidth="1.2" />
          <rect x="218" y={120 + i * 26} width={[46, 62, 38, 54][i]} height="5" rx="2.5" fill={C.line} opacity="0.7" />
        </g>
      ))}
      <rect x="212" y="222" width="52" height="0" fill="none" />
      {/* floating shield badge on the form */}
      <ShieldMark x={318} y={92} s={0.52} tone={C.green} glyph="check" />
      {/* person seated, gesturing at the form */}
      <Person x={104} y={150} scale={1.08} shirt={C.teal} hair={C.hairAlt} hairStyle="bun" />
      {/* pen */}
      <rect x="140" y="188" width="34" height="6" rx="3" fill={C.amber} transform="rotate(-28 157 191)" />
      <path d="M26 246 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 4. KYC verified on a phone ---------- */

export function KycVerified({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="KYC identity verified">
      <Blob cx={180} cy={166} rx={162} ry={116} fill={C.greenWash} />
      {/* phone */}
      <rect x="126" y="48" width="108" height="196" rx="18" fill={C.white} stroke={C.blueSoft} strokeWidth="3" />
      <rect x="136" y="62" width="88" height="168" rx="10" fill={C.paper} />
      <rect x="166" y="54" width="28" height="5" rx="2.5" fill={C.blueSoft} />
      {/* big green tick inside phone */}
      <circle cx="180" cy="126" r="34" fill={C.green} />
      <path d="M166 126 L176 137 L195 114" stroke={C.white} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="150" y="176" width="60" height="8" rx="4" fill={C.blueSoft} />
      <rect x="158" y="192" width="44" height="6" rx="3" fill={C.line} opacity="0.6" />
      {/* person approving beside the phone */}
      <Person x={72} y={162} scale={0.84} shirt={C.blue} hairStyle="short" />
      {/* floating ID card */}
      <g transform="rotate(-10 282 132)">
        <rect x="248" y="104" width="76" height="52" rx="8" fill={C.white} stroke={C.blueSoft} strokeWidth="2.2" />
        <circle cx="266" cy="124" r="10" fill={C.blueSoft} />
        <rect x="282" y="116" width="34" height="6" rx="3" fill={C.line} opacity="0.7" />
        <rect x="282" y="128" width="26" height="5" rx="2.5" fill={C.line} opacity="0.5" />
        <rect x="258" y="142" width="54" height="5" rx="2.5" fill={C.line} opacity="0.5" />
      </g>
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 5. Payment (sandbox) ---------- */

export function PaymentPhone({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Make a secure sandbox payment">
      <Blob cx={180} cy={168} rx={162} ry={116} fill={C.blueWash} />
      {/* phone */}
      <rect x="128" y="44" width="104" height="200" rx="18" fill={C.white} stroke={C.blueSoft} strokeWidth="3" />
      <rect x="138" y="58" width="84" height="172" rx="10" fill={C.paper} />
      {/* rupee coin on screen */}
      <circle cx="180" cy="116" r="32" fill={C.teal} />
      <text x="180" y="129" textAnchor="middle" fontSize="36" fontWeight="800" fill={C.white} fontFamily="Inter, sans-serif">
        ₹
      </text>
      <rect x="152" y="166" width="56" height="8" rx="4" fill={C.blueSoft} />
      <rect x="150" y="186" width="60" height="18" rx="9" fill={C.blue} />
      {/* floating coins */}
      <circle cx="72" cy="118" r="18" fill={C.amber} />
      <text x="72" y="126" textAnchor="middle" fontSize="20" fontWeight="800" fill={C.white} fontFamily="Inter, sans-serif">₹</text>
      <circle cx="294" cy="98" r="14" fill={C.green} />
      <text x="294" y="105" textAnchor="middle" fontSize="16" fontWeight="800" fill={C.white} fontFamily="Inter, sans-serif">₹</text>
      {/* card */}
      <g transform="rotate(12 286 176)">
        <rect x="252" y="152" width="74" height="48" rx="8" fill={C.white} stroke={C.blueSoft} strokeWidth="2.2" />
        <rect x="252" y="164" width="74" height="10" fill={C.ink} opacity="0.75" />
        <rect x="260" y="182" width="30" height="5" rx="2.5" fill={C.line} opacity="0.7" />
      </g>
      <ShieldMark x={78} y={186} s={0.5} tone={C.blue} glyph="check" />
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 6. Policy issued ---------- */

export function PolicyIssued({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Your policy has been issued">
      <Blob cx={180} cy={168} rx={164} ry={116} fill={C.greenWash} />
      {/* document */}
      <g transform="rotate(-5 172 148)">
        <rect x="104" y="62" width="136" height="172" rx="12" fill={C.white} stroke={C.blueSoft} strokeWidth="2.8" />
        <rect x="124" y="86" width="60" height="9" rx="4.5" fill={C.blue} />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x="124" y={110 + i * 18} width={[96, 80, 92, 68, 86][i]} height="7" rx="3.5" fill={C.line} opacity="0.45" />
        ))}
        <rect x="124" y="206" width="54" height="12" rx="6" fill={C.blueWash} />
      </g>
      {/* big success tick */}
      <circle cx="248" cy="196" r="34" fill={C.green} stroke={C.white} strokeWidth="5" />
      <path d="M234 196 L244 207 L263 184" stroke={C.white} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* celebrating person */}
      <Person x={64} y={166} scale={0.78} shirt={C.teal} hair={C.hairAlt} hairStyle="long" />
      {/* confetti */}
      <rect x="86" y="60" width="8" height="8" rx="2" fill={C.amber} transform="rotate(25 90 64)" />
      <rect x="270" y="78" width="8" height="8" rx="2" fill={C.blue} transform="rotate(-20 274 82)" />
      <circle cx="300" cy="126" r="5" fill={C.teal} />
      <circle cx="52" cy="112" r="4.5" fill={C.blue} opacity="0.7" />
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 7. AI assistant robot ---------- */

export function AiAssistant({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Ek Insurance AI assistant">
      <Blob cx={180} cy={168} rx={162} ry={116} fill={C.blueWash} />
      {/* antenna */}
      <line x1="180" y1="62" x2="180" y2="40" stroke={C.blue} strokeWidth="4" strokeLinecap="round" />
      <circle cx="180" cy="34" r="8" fill={C.teal} />
      {/* head */}
      <rect x="122" y="62" width="116" height="92" rx="24" fill={C.white} stroke={C.blue} strokeWidth="3.5" />
      <rect x="140" y="86" width="80" height="44" rx="16" fill={C.ink} />
      <circle cx="162" cy="108" r="8" fill={C.teal} />
      <circle cx="198" cy="108" r="8" fill={C.teal} />
      <path d="M172 122 Q180 128 188 122" stroke={C.teal} strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* ears */}
      <rect x="110" y="94" width="12" height="28" rx="6" fill={C.blue} />
      <rect x="238" y="94" width="12" height="28" rx="6" fill={C.blue} />
      {/* body */}
      <rect x="134" y="162" width="92" height="72" rx="20" fill={C.blue} />
      <rect x="152" y="182" width="56" height="34" rx="10" fill={C.white} opacity="0.95" />
      <path d="M166 199 L176 209 L194 189" stroke={C.blue} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* arms */}
      <rect x="110" y="172" width="20" height="46" rx="10" fill={C.blueDeep} />
      <rect x="230" y="172" width="20" height="46" rx="10" fill={C.blueDeep} />
      {/* chat bubbles */}
      <g>
        <rect x="248" y="78" width="78" height="42" rx="12" fill={C.white} stroke={C.blueSoft} strokeWidth="2.2" />
        <path d="M262 120 L258 134 L276 120 Z" fill={C.white} stroke={C.blueSoft} strokeWidth="2.2" />
        <circle cx="270" cy="99" r="4" fill={C.line} />
        <circle cx="286" cy="99" r="4" fill={C.line} />
        <circle cx="302" cy="99" r="4" fill={C.line} />
      </g>
      <g>
        <rect x="36" y="128" width="62" height="34" rx="10" fill={C.teal} opacity="0.92" />
        <rect x="48" y="142" width="38" height="6" rx="3" fill={C.white} opacity="0.9" />
      </g>
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 8. Claim tracking ---------- */

export function ClaimTracking({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 300" className={className} style={style} role="img" aria-label="Raise and track a claim">
      <Blob cx={180} cy={168} rx={162} ry={116} fill={C.blueWash} />
      {/* clipboard */}
      <rect x="112" y="56" width="136" height="186" rx="14" fill={C.white} stroke={C.blueSoft} strokeWidth="2.8" />
      <rect x="152" y="46" width="56" height="20" rx="8" fill={C.blue} />
      {/* timeline */}
      {[0, 1, 2, 3].map((i) => {
        const cy = 102 + i * 36;
        const done = i < 2;
        return (
          <g key={i}>
            {i < 3 && <line x1="140" y1={cy + 11} x2="140" y2={cy + 25} stroke={C.blueSoft} strokeWidth="3" />}
            <circle cx="140" cy={cy} r="11" fill={done ? C.green : i === 2 ? C.amber : C.paper} stroke={done || i === 2 ? "none" : C.blueSoft} strokeWidth="2.5" />
            {done && <path d={`M135 ${cy} L139 ${cy + 4} L146 ${cy - 4}`} stroke={C.white} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            <rect x="160" y={cy - 8} width={[70, 62, 74, 52][i]} height="7" rx="3.5" fill={C.line} opacity="0.55" />
            <rect x="160" y={cy + 3} width={[46, 38, 50, 34][i]} height="5" rx="2.5" fill={C.line} opacity="0.35" />
          </g>
        );
      })}
      {/* person with magnifier */}
      <Person x={66} y={172} scale={0.72} shirt={C.teal} hairStyle="short" />
      <circle cx="286" cy="150" r="24" fill="none" stroke={C.blue} strokeWidth="6" />
      <line x1="303" y1="167" x2="320" y2="184" stroke={C.blue} strokeWidth="7" strokeLinecap="round" />
      <path d="M26 258 H334" stroke={C.blueSoft} strokeWidth="3" />
    </svg>
  );
}

/* ---------- 9. Compare plans ---------- */

export function ComparePlans({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 240" className={className} style={style} role="img" aria-label="Compare health plans side by side">
      <Blob cx={180} cy={136} rx={164} ry={96} fill={C.blueWash} />
      {[0, 1, 2].map((i) => {
        const x = 62 + i * 84;
        const h = [96, 128, 108][i];
        const top = 186 - h;
        const popular = i === 1;
        return (
          <g key={i}>
            <rect x={x} y={top} width="64" height={h} rx="10" fill={C.white} stroke={popular ? C.blue : C.blueSoft} strokeWidth={popular ? 3 : 2.2} />
            <rect x={x + 12} y={top + 16} width="40" height="7" rx="3.5" fill={popular ? C.blue : C.line} opacity={popular ? 1 : 0.5} />
            <rect x={x + 12} y={top + 32} width="28" height="6" rx="3" fill={C.line} opacity="0.4" />
            <rect x={x + 12} y={top + 50} width="40" height="14" rx="7" fill={popular ? C.blue : C.blueWash} />
            {popular && <ShieldMark x={x + 32} y={top - 22} s={0.34} tone={C.amber} glyph="check" />}
          </g>
        );
      })}
      <path d="M26 200 H334" stroke={C.blueSoft} strokeWidth="3" />
      <Person x={310} y={128} scale={0.56} shirt={C.teal} hair={C.hairAlt} hairStyle="long" />
    </svg>
  );
}

/* ---------- 10. Small inline spot: premium breakdown ---------- */

export function PremiumBreakdown({ className = "", style }) {
  return (
    <svg viewBox="0 0 360 220" className={className} style={style} role="img" aria-label="Transparent premium breakdown">
      <Blob cx={180} cy={124} rx={164} ry={92} fill={C.blueWash} />
      <rect x="92" y="38" width="150" height="142" rx="12" fill={C.white} stroke={C.blueSoft} strokeWidth="2.6" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x="110" y={62 + i * 26} width={[64, 78, 52][i]} height="7" rx="3.5" fill={C.line} opacity="0.5" />
          <rect x="196" y={62 + i * 26} width="28" height="7" rx="3.5" fill={C.blue} opacity="0.6" />
        </g>
      ))}
      <line x1="110" y1="146" x2="224" y2="146" stroke={C.blueSoft} strokeWidth="2" />
      <rect x="110" y="156" width="52" height="10" rx="5" fill={C.ink} opacity="0.8" />
      <rect x="186" y="156" width="38" height="10" rx="5" fill={C.green} />
      <circle cx="276" cy="78" r="20" fill={C.amber} />
      <text x="276" y="86" textAnchor="middle" fontSize="22" fontWeight="800" fill={C.white} fontFamily="Inter, sans-serif">₹</text>
      <ShieldMark x={62} y={118} s={0.46} tone={C.teal} glyph="check" />
    </svg>
  );
}

export { C as IllustrationPalette };
