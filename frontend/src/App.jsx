import { useEffect, useState } from "react";
import {
  Shield,
  Home,
  ShoppingBag,
  FileText,
  Bot,
  UserRound,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";
import TopNav from "./components/TopNav";
import { apiFetch, getToken, setToken } from "./utils/api";
import { firebaseSignOut } from "./utils/firebase";
import LandingQuotePage from "./components/LandingQuotePage";
import QuickQuotePage from "./components/QuickQuotePage";
import AuthKycPage from "./components/AuthKycPage";
import PortalLoginPage from "./components/PortalLoginPage";
import ComparePlansPage from "./components/ComparePlansPage";
import QuoteBreakdownPage from "./components/QuoteBreakdownPage";
import ProposalPage from "./components/ProposalPage";
import PaymentIssuedPage from "./components/PaymentIssuedPage";
import DashboardPoliciesPage from "./components/DashboardPoliciesPage";
import ClaimsPage from "./components/ClaimsPage";
import AiHubPage from "./components/AiHubPage";
import ProfilePage from "./components/ProfilePage";
import AdminDashboardPage from "./components/AdminDashboardPage";
import ClaimsDashboardPage from "./components/ClaimsDashboardPage";
import FloatingChatbot from "./components/FloatingChatbot";

const PAGE_TO_PATH = {
  home: "/",
  quick_quote: "/quick-quote",
  auth: "/login",
  plans: "/plans",
  compare: "/plans",
  breakdown: "/breakdown",
  proposal: "/proposal",
  payment: "/payment",
  policies: "/policies",
  profile: "/profile",
  claims: "/claims",
  ai: "/ai",
  admin_portal_login: "/admin",
  admin_dashboard: "/admin/dashboard",
  claims_portal_login: "/claims-staff",
  claims_dashboard: "/claims-staff/dashboard",
};

function pageFromPath(pathname) {
  const p = (pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
  if (p === "/admin" || p === "/admin/login") return { page: "admin_portal_login", authMode: "login" };
  if (p === "/admin/dashboard") return { page: "admin_dashboard", authMode: "login" };
  if (p === "/claims-staff" || p === "/claims-staff/login") return { page: "claims_portal_login", authMode: "login" };
  if (p === "/claims-staff/dashboard") return { page: "claims_dashboard", authMode: "login" };
  if (p === "/quick-quote") return { page: "quick_quote", authMode: "login" };
  if (p === "/register") return { page: "auth", authMode: "register" };
  if (p === "/login") return { page: "auth", authMode: "login" };
  if (p === "/plans") return { page: "compare", authMode: "login" };
  if (p === "/breakdown") return { page: "breakdown", authMode: "login" };
  if (p === "/proposal") return { page: "proposal", authMode: "login" };
  if (p === "/payment") return { page: "payment", authMode: "login" };
  if (p === "/policies") return { page: "policies", authMode: "login" };
  if (p === "/claims") return { page: "claims", authMode: "login" };
  if (p === "/ai") return { page: "ai", authMode: "login" };
  return { page: "home", authMode: "login" };
}

export default function App() {
  const initialRoute = pageFromPath(window.location.pathname);
  const [page, setPageState] = useState(initialRoute.page);
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState(initialRoute.authMode);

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
  const [aiTab, setAiTab] = useState("rag");
  const [aiPlanFilter, setAiPlanFilter] = useState("BG-FS");

  const setPage = (nextPage, modeOverride = null) => {
    setPageState(nextPage);
    let targetPath = PAGE_TO_PATH[nextPage] || "/";
    if (nextPage === "auth" && (modeOverride === "register" || authMode === "register")) {
      targetPath = "/register";
    }
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ page: nextPage }, "", targetPath);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const r = pageFromPath(window.location.pathname);
      setAuthMode(r.authMode);
      setPageState(r.page);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (getToken()) {
      apiFetch("/api/auth/me")
        .then((u) => {
          setUser(u);
          const currentPath = window.location.pathname.toLowerCase();
          if (currentPath.startsWith("/admin") && u.role === "admin") {
            setPage("admin_dashboard");
          } else if (currentPath.startsWith("/claims-staff") && u.role !== "customer") {
            setPage("claims_dashboard");
          }
        })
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

  const navigate = (target, opts = {}) => {
    const staff = user && user.role !== "customer";
    if (opts.auth && !user) {
      setAuthMode("login");
      setPage("auth", "login");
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
  const isDashboardSidebarPage = user && (page === "policies" || page === "claims" || page === "ai" || page === "profile");

  return (
    <div>
      <TopNav
        page={page}
        user={user}
        onNavigate={navigate}
        onLogout={handleLogout}
        onLogin={() => { setAuthMode("login"); setPage("auth", "login"); }}
        onRegister={() => { setAuthMode("register"); setPage("auth", "register"); }}
      />

      <div className="app-shell">
        {isDashboardSidebarPage && (
          <aside className="sidebar">
            <button className={`side-btn ${page === "home" ? "active" : ""}`} onClick={() => setPage("home")}>
              <Home size={16} /> Dashboard
            </button>
            <button className={`side-btn ${page === "quick_quote" || page === "compare" ? "active" : ""}`} onClick={() => setPage("quick_quote")}>
              <ShoppingBag size={16} /> Buy Insurance
            </button>
            {!isStaff && (
              <>
                <button className={`side-btn ${page === "policies" ? "active" : ""}`} onClick={() => setPage("policies")}>
                  <Shield size={16} /> My Policies
                </button>
                <button className={`side-btn ${page === "claims" ? "active" : ""}`} onClick={() => { setClaimInitialPolicy(null); setPage("claims"); }}>
                  <FileText size={16} /> My Claims
                </button>
              </>
            )}
            {isStaff && (
              <button className="side-btn" onClick={() => setPage("claims_dashboard")}>
                <ClipboardCheck size={16} /> Claims Console
              </button>
            )}
            {user.role === "admin" && (
              <button className="side-btn" onClick={() => setPage("admin_dashboard")}>
                <ShieldCheck size={16} /> Admin Console
              </button>
            )}
            <button className={`side-btn ${page === "ai" ? "active" : ""}`} onClick={() => setPage("ai")}>
              <Bot size={16} /> Ask Ek Insurance (AI)
            </button>
            <button className={`side-btn ${page === "profile" ? "active" : ""}`} onClick={() => setPage("profile")}>
              <UserRound size={16} /> My Profile
            </button>
          </aside>
        )}

        <main className="main-area">
          {page === "home" && (
            <LandingQuotePage onStartQuickQuote={() => setPage("quick_quote")} />
          )}

          {page === "quick_quote" && (
            <QuickQuotePage
              quoteParams={quoteParams}
              setQuoteParams={setQuoteParams}
              onGetQuotes={() => setPage("compare")}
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
              onSwitchPortal={() => setPage("claims_portal_login")}
            />
          )}

          {page === "claims_portal_login" && (
            <PortalLoginPage
              portal="claims_staff"
              onAuthSuccess={handleAuthSuccess}
              onBackHome={() => setPage("home")}
              onSwitchPortal={() => setPage("admin_portal_login")}
            />
          )}

          {page === "admin_dashboard" && (
            user?.role === "admin" ? (
              <AdminDashboardPage user={user} />
            ) : (
              <PortalLoginPage
                portal="admin"
                onAuthSuccess={handleAuthSuccess}
                onBackHome={() => setPage("home")}
                onSwitchPortal={() => setPage("claims_portal_login")}
              />
            )
          )}

          {page === "claims_dashboard" && (
            user && user.role !== "customer" ? (
              <ClaimsDashboardPage user={user} />
            ) : (
              <PortalLoginPage
                portal="claims_staff"
                onAuthSuccess={handleAuthSuccess}
                onBackHome={() => setPage("home")}
                onSwitchPortal={() => setPage("admin_portal_login")}
              />
            )
          )}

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
              onNeedAuth={() => { setAuthMode("login"); setPage("auth", "login"); }}
              onOpenAi={() => { setAiTab("rag"); setPage("ai"); }}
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

          {page === "profile" && <ProfilePage user={user} />}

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

      {page !== "ai" && <FloatingChatbot onGetQuoteFromAdvisor={handleGetQuoteFromAdvisor} />}
    </div>
  );
}
