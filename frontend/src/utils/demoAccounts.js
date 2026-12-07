// Demo accounts seeded by backend/app/seed.py, matching the hackathon brief
// section 3.12. Synthetic data only -- no real person's details.
export const DEMO_ACCOUNTS = {
  customer: [
    { email: "neha.kulkarni@example.com", password: "Demo@1234", label: "Customer", note: "Holds Care Plus policy" },
    { email: "priya.nair@example.com", password: "Demo@1234", label: "Customer", note: "Family Shield, wording 2025.2" },
  ],
  claims_staff: [
    { email: "sunil.pawar@secureshield.example", password: "Demo@1234", label: "Claims officer", note: "Authority up to ₹1,00,000" },
    { email: "rahul.verma@secureshield.example", password: "Demo@1234", label: "Senior claims manager", note: "Decides above ₹1,00,000" },
    { email: "meena.iyer@secureshield.example", password: "Demo@1234", label: "Underwriter", note: "Reviews referred proposals" },
  ],
  admin: [
    { email: "admin@secureshield.example", password: "Demo@1234", label: "Administrator", note: "Plans, rating, knowledge base" },
  ],
};

/** True when Firebase rejected the sign-in because it has no such user. */
export function isFirebaseUnknownUser(err) {
  const code = err?.code || "";
  const msg = String(err?.message || "");
  return (
    code === "auth/user-not-found" ||
    code === "auth/wrong-password" ||
    code === "auth/invalid-credential" ||
    code === "auth/invalid-login-credentials" ||
    msg.includes("auth/user-not-found") ||
    msg.includes("auth/wrong-password") ||
    msg.includes("auth/invalid-credential") ||
    msg.includes("auth/invalid-login-credentials")
  );
}
