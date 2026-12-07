/**
 * Ek Insurance — User-supplied clean line-art illustration components.
 * Uses mix-blend-mode: multiply so white paper backgrounds blend seamlessly
 * into the pastel sky-blue marketplace canvas.
 */

function ArtImg({ src, alt, className = "", style = {} }) {
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={{
        display: "block",
        width: "100%",
        height: "auto",
        objectFit: "contain",
        mixBlendMode: "multiply",
        filter: "contrast(1.07) brightness(1.03)",
        userSelect: "none",
        ...style,
      }}
    />
  );
}

export function HeroFamily({ className = "", style }) {
  return (
    <ArtImg
      src="/images/hero-family.png"
      alt="We cover everyone in our happy family — Ek Insurance"
      className={className}
      style={{ maxWidth: "100%", borderRadius: 12, ...style }}
    />
  );
}

export function QuoteShieldFamily({ className = "", style }) {
  return (
    <ArtImg
      src="/images/quick-quote-family.jpg"
      alt="Get a quick quote for your family"
      className={className}
      style={style}
    />
  );
}

export function RegisterDesk({ className = "", style }) {
  return (
    <ArtImg
      src="/images/register-kyc.jpg"
      alt="Create your account with KYC"
      className={className}
      style={style}
    />
  );
}

export function KycVerified({ className = "", style }) {
  return (
    <ArtImg
      src="/images/kyc-verified.jpg"
      alt="KYC identity verified"
      className={className}
      style={style}
    />
  );
}

export function PaymentPhone({ className = "", style }) {
  return (
    <ArtImg
      src="/images/payment-phone.jpg"
      alt="Make a secure sandbox payment"
      className={className}
      style={style}
    />
  );
}

export function PolicyIssued({ className = "", style }) {
  return (
    <ArtImg
      src="/images/policy-issued.jpg"
      alt="Your policy has been issued"
      className={className}
      style={style}
    />
  );
}

export function ClaimTracking({ className = "", style }) {
  return (
    <ArtImg
      src="/images/claim-clipboard.jpg"
      alt="Raise and track a claim"
      className={className}
      style={style}
    />
  );
}

export function AiAssistant({ className = "", style }) {
  return (
    <ArtImg
      src="/images/support-advisor.jpg"
      alt="Ek Insurance AI assistant and support"
      className={className}
      style={style}
    />
  );
}

export function ComparePlans({ className = "", style }) {
  return (
    <ArtImg
      src="/images/family-umbrella.jpg"
      alt="Compare health plans for your family"
      className={className}
      style={style}
    />
  );
}

export function HospitalNetwork({ className = "", style }) {
  return (
    <ArtImg
      src="/images/hospital-network.jpg"
      alt="Cashless network hospitals"
      className={className}
      style={style}
    />
  );
}

export function WaitingQueue({ className = "", style }) {
  return (
    <ArtImg
      src="/images/waiting-queue.jpg"
      alt="Claims processing queue and waiting periods"
      className={className}
      style={style}
    />
  );
}

export function MotorShield({ className = "", style }) {
  return (
    <ArtImg
      src="/images/motor-shield.jpg"
      alt="Motor insurance protection"
      className={className}
      style={style}
    />
  );
}
