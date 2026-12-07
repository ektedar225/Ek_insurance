import { useEffect, useState } from "react";
import {
  Shield,
  Home,
  SlidersHorizontal,
  FileText,
  Bot,
  LayoutDashboard,
  ClipboardCheck,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import TopNav from "./components/TopNav";
import { apiFetch, getToken, setToken } from "./utils/api";
import { firebaseSignOut } from "./utils/firebase";
import LandingQuotePage from "./components/LandingQuotePage";
import AuthKycPage from "./components/AuthKycPage";
import PortalLoginPage from "./components/PortalLoginPage";
import ComparePlansPage from "./components/ComparePlansPage";
import QuoteBreakdownPage from "./components/QuoteBreakdownPage";
import ProposalPage from "./components/ProposalPage";
import PaymentIssuedPage from "./components/PaymentIssuedPage";
import DashboardPoliciesPage from "./components/DashboardPoliciesPage";
import ClaimsPage from "./components/ClaimsPage";
import AiHubPage from "./components/AiHubPage";
import AdminDashboardPage from "./components/AdminDashboardPage";
import ClaimsDashboardPage from "./components/ClaimsDashboardPage";
import FloatingChatbot from "./components/FloatingChatbot";

export default function App() {
  const [page, setPage] = useState("home");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");

  const [quoteParams, setQuoteParams] = useState({
    members: [
      { relationship: "self", age: 35 },
      { relationship: "spouse", age: 33 },
      { relationship: "child", age: 6 },
    ],
    pinCode: "411013",
    mobile: "9876543210",
    coverAmount: 1000000,
  });
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedAddons, setSelectedAddons] = useState(["critical_illness", "personal_accident"]);
  const [savedQuote, setSavedQuote] = useState(null);
  const [activeProposal, setActiveProposal] = useState(null);
  const [claimInitialPolicy, setClaimInitialPolicy] = useState(null);
  const [aiTab, setAiTab] = useState("advisor");
  const [aiPlanFilter, setAiPlanFilter] = useState("BG-FS");

  useEffect(() => {
    if (getToken()) {
      apiFetch("/api/auth/me")
        .then(setUser)
        .catch(() => setToken(""));
    }
  }, []);

  const handleLogout = async () => {
    await firebaseSignOut();
    setToken("");
    setUser(null);
    setPage("home");
  };

  const handleAuthSuccess = (u) => {
    setUser(u);
    if (u.role === "admin") setPage("admin_dashboard");
    else if (u.role !== "customer") setPage("claims_dashboard");
    else setPage("policies");
  };

  const handleGetQuoteFromAdvisor = async (planId, coverAmount, memberAges) => {
    const members = (memberAges || [35, 33, 6]).map((age, idx) => ({
      relationship: idx === 0 ? "self" : idx === 1 && age >= 18 ? "spouse" : "child",
      age,
    }));
    const newParams = { ...quoteParams, members, coverAmount: coverAmount || 1000000 };
    setQuoteParams(newParams);
    const data = await apiFetch(
      `/api/plans?members=${members.map((m) => `${m.relationship}:${m.age}`).join(",")}&cover=${newParams.coverAmount}&pin=${newParams.pinCode}`
    );
    const found = (data.plans || []).find((p) => p.id === planId) || data.plans?.[0];
    if (found) {
      setSelectedPlan(found);
      setPage("breakdown");
    } else {
      setPage("compare");
    }
  };

  const handleCompareFromAdvisor = (coverAmount, memberAges) => {
    const members = (memberAges || [35, 33, 6]).map((age, idx) => ({
      relationship: idx === 0 ? "self" : idx === 1 && age >= 18 ? "spouse" : "child",
      age,
    }));
    setQuoteParams({ ...quoteParams, members, coverAmount: coverAmount || 1000000 });
    setPage("compare");
  };

  /** Central router used by the top navigation and the sidebar. */
  const navigate = (target, opts = {}) => {
    const staff = user && user.role !== "customer";
    if (opts.auth && !user) {
      setAuthMode("login");
      setPage("auth");
      return;
    }
    switch (target) {
      case "ai_rag":
        setAiTab("rag");
        setPage("ai");
        return;
      case "ai_advisor":
        setAiTab("advisor");
        setPage("ai");
        return;
      case "claims_staff":
        setPage(staff ? "claims_dashboard" : "claims_portal_login");
        return;
      case "admin":
        setPage(user?.role === "admin" ? "admin_dashboard" : "admin_portal_login");
        return;
      case "claims":
        setClaimInitialPolicy(null);
        setPage("claims");
        return;
      default:
        setPage(target);
    }
  };

  const isStaff = user && user.role !== "customer";
  const isDedicatedPortalView = page === "admin_dashboard" || page === "claims_dashboard";

  return (
    <div>
      <TopNav
        page={page}
        user={user}
        onNavigate={navigate}
        onLogout={handleLogout}
        onLogin={() => { setAuthMode("login"); setPage("auth"); }}
        onRegister={() => { setAuthMode("register"); setPage("auth"); }}
      />

      <div className="app-shell">
        {user && !isDedicatedPortalView && (
          <aside className="sidebar">
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "#64748b", padding: "6px 12px" }}>
              SecureShield Workspace
            </div>
            <button className={`side-btn ${page === "home" ? "active" : ""}`} onClick={() => setPage("home")}>
              <Home size={16} /> Quick Quote
            </button>
            <button className={`side-btn ${page === "compare" ? "active" : ""}`} onClick={() => setPage("compare")}>
              <SlidersHorizontal size={16} /> Compare Plans
            </button>
            {!isStaff && (
              <>
                <button className={`side-btn ${page === "policies" ? "active" : ""}`} onClick={() => setPage("policies")}>
                  <LayoutDashboard size={16} /> My Policies
                </button>
                <button className={`side-btn ${page === "claims" ? "active" : ""}`} onClick={() => { setClaimInitialPolicy(null); setPage("claims"); }}>
                  <FileText size={16} /> My Claims
                </button>
              </>
            )}
            {isStaff && (
              <button className={`side-btn ${page === "claims_dashboard" ? "active" : ""}`} onClick={() => setPage("claims_dashboard")}>
                <ClipboardCheck size={16} /> Claims Staff Dashboard
              </button>
            )}
            {user.role === "admin" && (
              <button className={`side-btn ${page === "admin_dashboard" ? "active" : ""}`} onClick={() => setPage("admin_dashboard")}>
                <ShieldCheck size={16} /> Admin Dashboard
              </button>
            )}
            <button className={`side-btn ${page === "ai" ? "active" : ""}`} onClick={() => setPage("ai")}>
              <Bot size={16} /> Ask SecureShield (AI)
            </button>
          </aside>
        )}

        <main className="main-area">
          {page === "home" && (
            <LandingQuotePage
              quoteParams={quoteParams}
              setQuoteParams={setQuoteParams}
              onGetQuotes={() => setPage("compare")}
              onOpenAiHub={() => { setAiTab("advisor"); setPage("ai"); }}
            />
          )}

          {page === "auth" && (
            <AuthKycPage
              initialMode={authMode}
              onAuthSuccess={handleAuthSuccess}
              onContinueToPlans={() => setPage("compare")}
            />
          )}

          {page === "admin_portal_login" && (
            <PortalLoginPage
              portal="admin"
              onAuthSuccess={handleAuthSuccess}
              onBackHome={() => setPage("home")}
            />
          )}

          {page === "claims_portal_login" && (
            <PortalLoginPage
              portal="claims_staff"
              onAuthSuccess={handleAuthSuccess}
              onBackHome={() => setPage("home")}
            />
          )}

          {page === "admin_dashboard" && <AdminDashboardPage user={user} />}

          {page === "claims_dashboard" && <ClaimsDashboardPage user={user} />}

          {page === "compare" && (
            <ComparePlansPage
              quoteParams={quoteParams}
              setQuoteParams={setQuoteParams}
              onSelectPlan={(plan) => {
                setSelectedPlan(plan);
                setPage("breakdown");
              }}
            />
          )}

          {page === "breakdown" && (
            <QuoteBreakdownPage
              selectedPlan={selectedPlan}
              quoteParams={quoteParams}
              setQuoteParams={setQuoteParams}
              selectedAddons={selectedAddons}
              setSelectedAddons={setSelectedAddons}
              user={user}
              onBackToCompare={() => setPage("compare")}
              onProceedProposal={(breakdown, saved) => {
                setSavedQuote(saved);
                setPage("proposal");
              }}
            />
          )}

          {page === "proposal" && (
            <ProposalPage
              selectedPlan={selectedPlan}
              quoteParams={quoteParams}
              selectedAddons={selectedAddons}
              savedQuote={savedQuote}
              user={user}
              onNeedAuth={() => { setAuthMode("login"); setPage("auth"); }}
              onProposalAccepted={(prop) => {
                setActiveProposal(prop);
                setPage("payment");
              }}
            />
          )}

          {page === "payment" && (
            <PaymentIssuedPage
              proposal={activeProposal}
              selectedPlan={selectedPlan}
              user={user}
              onGoToPolicies={() => setPage("policies")}
            />
          )}

          {page === "policies" && (
            <DashboardPoliciesPage
              user={user}
              onRaiseClaimForPolicy={(pol) => {
                setClaimInitialPolicy(pol);
                setPage("claims");
              }}
              onAskAboutPolicy={(pol) => {
                setAiPlanFilter(pol.plan_id);
                setAiTab("rag");
                setPage("ai");
              }}
            />
          )}

          {page === "claims" && <ClaimsPage user={user} initialPolicy={claimInitialPolicy} />}

          {page === "ai" && (
            <AiHubPage
              user={user}
              initialTab={aiTab}
              initialPlanFilter={aiPlanFilter}
              onGetQuoteFromAdvisor={handleGetQuoteFromAdvisor}
              onCompareFromAdvisor={handleCompareFromAdvisor}
            />
          )}
        </main>
      </div>

      <FloatingChatbot onGetQuoteFromAdvisor={handleGetQuoteFromAdvisor} />
    </div>
  );
}
