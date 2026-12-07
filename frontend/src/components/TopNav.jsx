import { useEffect, useRef, useState } from "react";
import {
  HeartPulse, Car, Building2, RefreshCw, FileText, LifeBuoy, ChevronDown,
  Shield, UserCircle, LogOut, ClipboardCheck, ShieldCheck, Bot, Lock,
  SlidersHorizontal, Home, BadgePercent, BookOpen, Phone,
} from "lucide-react";

/** Category mega-menu definition — Ek Insurance navigation. */
const MENUS = [
  {
    key: "health",
    label: "Health",
    icon: HeartPulse,
    items: [
      { title: "Quick quote", sub: "Cover your family in under a minute", go: "home", icon: Home },
      { title: "Compare health plans", sub: "Room rent, co-pay, waiting periods side by side", go: "compare", icon: SlidersHorizontal },
      { title: "Premium breakdown", sub: "See every rating factor that builds your price", go: "compare", icon: BadgePercent },
    ],
  },
  {
    key: "motor",
    label: "Motor",
    icon: Car,
    items: [
      { title: "Car insurance", sub: "Stretch extension — same journey, motor rating inputs", soon: true, icon: Car },
      { title: "Two-wheeler insurance", sub: "Stretch extension", soon: true, icon: Car },
    ],
  },
  {
    key: "business",
    label: "Business",
    icon: Building2,
    items: [
      { title: "Group health cover", sub: "Stretch extension for SME employers", soon: true, icon: Building2 },
      { title: "Shop & office package", sub: "Stretch extension", soon: true, icon: Building2 },
    ],
  },
  {
    key: "renewal",
    label: "Renewal",
    icon: RefreshCw,
    items: [
      { title: "Renew a policy", sub: "Grace period and continuity rules apply", go: "policies", auth: true, icon: RefreshCw },
      { title: "Renewal & portability rules", sub: "Ask the knowledge assistant (AI-B)", go: "ai_rag", icon: BookOpen },
    ],
  },
  {
    key: "claims",
    label: "Claims",
    icon: FileText,
    items: [
      { title: "Raise a claim", sub: "Intimate a cashless or reimbursement claim", go: "claims", auth: true, icon: FileText },
      { title: "Track a claim", sub: "Follow every stage to the officer's decision", go: "claims", auth: true, icon: ClipboardCheck },
      { title: "Claims staff console", sub: "Officer, manager and AI-C agent queue", go: "claims_staff", icon: ShieldCheck },
    ],
  },
  {
    key: "support",
    label: "Support",
    icon: LifeBuoy,
    items: [
      { title: "Ask Ek Insurance (AI)", sub: "Grounded answers from approved policy wordings", go: "ai_rag", icon: Bot },
      { title: "Plan advisor (AI)", sub: "Describe your family, get a ranked shortlist", go: "ai_advisor", icon: Bot },
      { title: "Admin portal (/admin)", sub: "Knowledge versions, guardrails, kill switch", go: "admin", icon: ShieldCheck },
      { title: "Contact care", sub: "1800-000-0000 · care@ekinsurance.example", soon: true, icon: Phone },
    ],
  },
];

function initialsOf(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "GU";
}

export default function TopNav({ page, user, onNavigate, onLogout, onLogin, onRegister }) {
  const [openMenu, setOpenMenu] = useState(null);
  const [openAvatar, setOpenAvatar] = useState(false);
  const navRef = useRef(null);
  const avatarRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) setOpenMenu(null);
      if (avatarRef.current && !avatarRef.current.contains(e.target)) setOpenAvatar(false);
    };
    const onEsc = (e) => {
      if (e.key === "Escape") { setOpenMenu(null); setOpenAvatar(false); }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const pick = (item) => {
    if (item.soon) return;
    setOpenMenu(null);
    onNavigate(item.go, { auth: item.auth });
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand" onClick={() => onNavigate("home")}>
          <div className="brand-icon">
            <Shield size={19} strokeWidth={2.6} />
          </div>
          <div>
            <div className="brand-title">Ek Insurance</div>
            <div className="brand-sub">Insurance Marketplace</div>
          </div>
        </div>

        <nav className="navmenu" ref={navRef}>
          {MENUS.map((menu) => {
            const open = openMenu === menu.key;
            return (
              <div className="navmenu-item" key={menu.key}>
                <button
                  className={`navmenu-trigger ${open ? "open" : ""}`}
                  onClick={() => setOpenMenu(open ? null : menu.key)}
                  aria-expanded={open}
                  aria-haspopup="true"
                >
                  {menu.label}
                  <ChevronDown size={14} className="navmenu-chev" />
                </button>
                {open && (
                  <div className="navmenu-panel" role="menu">
                    {menu.items.map((item) => {
                      const Ico = item.icon;
                      return (
                        <button
                          key={item.title}
                          className="navmenu-link"
                          role="menuitem"
                          disabled={item.soon}
                          onClick={() => pick(item)}
                        >
                          <span className="navmenu-link-icon">
                            <Ico size={15} />
                          </span>
                          <span>
                            <span className="navmenu-link-title">
                              {item.title}
                              {item.soon && <span className="nav-soon">Soon</span>}
                            </span>
                            <span className="navmenu-link-sub" style={{ display: "block" }}>{item.sub}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <button className="nav-pill" onClick={() => onNavigate("policies", { auth: true })}>
            <Shield size={15} /> My Policy
          </button>

          {user ? (
            <div style={{ position: "relative" }} ref={avatarRef}>
              <button
                className="nav-avatar"
                onClick={() => setOpenAvatar((v) => !v)}
                title={user.full_name}
                aria-haspopup="true"
                aria-expanded={openAvatar}
              >
                {initialsOf(user.full_name)}
              </button>
              {openAvatar && (
                <div className="avatar-menu">
                  <div className="avatar-menu-head">
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--navy)" }}>{user.full_name}</div>
                    <div style={{ fontSize: 11.5, color: "var(--muted)", textTransform: "capitalize" }}>
                      {user.role.replaceAll("_", " ")}
                      {user.pan_masked ? ` · ${user.pan_masked}` : ""}
                    </div>
                  </div>
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onNavigate("policies", { auth: true }); }}>
                    <span className="navmenu-link-icon"><Shield size={15} /></span>
                    <span className="navmenu-link-title">My policies</span>
                  </button>
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onNavigate("claims", { auth: true }); }}>
                    <span className="navmenu-link-icon"><FileText size={15} /></span>
                    <span className="navmenu-link-title">My claims</span>
                  </button>
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onNavigate("ai_rag"); }}>
                    <span className="navmenu-link-icon"><Bot size={15} /></span>
                    <span className="navmenu-link-title">Ask Ek Insurance (AI)</span>
                  </button>
                  <a
                    href="/claims-staff"
                    className="navmenu-link"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => { e.preventDefault(); setOpenAvatar(false); onNavigate("claims_staff"); }}
                  >
                    <span className="navmenu-link-icon"><ClipboardCheck size={15} /></span>
                    <span className="navmenu-link-title">Claims Staff Portal</span>
                  </a>
                  <a
                    href="/admin"
                    className="navmenu-link"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => { e.preventDefault(); setOpenAvatar(false); onNavigate("admin"); }}
                  >
                    <span className="navmenu-link-icon"><ShieldCheck size={15} /></span>
                    <span className="navmenu-link-title">Admin Portal</span>
                  </a>
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onLogout(); }}>
                    <span className="navmenu-link-icon"><LogOut size={15} /></span>
                    <span className="navmenu-link-title">Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }} ref={avatarRef}>
              <button className="btn btn-primary btn-sm" onClick={onLogin}>
                <UserCircle size={15} /> Sign in
              </button>
              <button
                className="nav-avatar"
                onClick={() => setOpenAvatar((v) => !v)}
                title="Account & Staff Portals"
                aria-haspopup="true"
                aria-expanded={openAvatar}
              >
                <ChevronDown size={15} />
              </button>
              {openAvatar && (
                <div className="avatar-menu">
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onLogin(); }}>
                    <span className="navmenu-link-icon"><UserCircle size={15} /></span>
                    <span className="navmenu-link-title">Customer Sign In</span>
                  </button>
                  <button className="navmenu-link" onClick={() => { setOpenAvatar(false); onRegister(); }}>
                    <span className="navmenu-link-icon"><Lock size={15} /></span>
                    <span className="navmenu-link-title">Register & KYC</span>
                  </button>
                  <a
                    href="/claims-staff"
                    className="navmenu-link"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => { e.preventDefault(); setOpenAvatar(false); onNavigate("claims_staff"); }}
                  >
                    <span className="navmenu-link-icon"><ClipboardCheck size={15} /></span>
                    <span className="navmenu-link-title">Claims Staff (/claims-staff)</span>
                  </a>
                  <a
                    href="/admin"
                    className="navmenu-link"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => { e.preventDefault(); setOpenAvatar(false); onNavigate("admin"); }}
                  >
                    <span className="navmenu-link-icon"><ShieldCheck size={15} /></span>
                    <span className="navmenu-link-title">Admin Portal (/admin)</span>
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
