import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Download,
  Ellipsis,
  House,
  Landmark,
  Menu,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import "./App.css";
import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  ChevronDown,
  CircleHelp,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";

type Section = "Overview" | "Transactions" | "Accounts" | "Cards" | "Insights";

type Transaction = {
  id: number;
  name: string;
  detail: string;
  amount_cents: number;
  direction: "credit" | "debit";
  category: "Transfer";
  date: string;
};

type Account = {
  id: number;
  label: string;
  type: "checking" | "savings";
  number: string;
  balance_cents: number;
};

type Dashboard = {
  user: { id: number; email: string; role: "admin" | "user" };
  accounts: Account[];
  transactions: Transaction[];
};

type AdminUser = { id: number; email: string; role: string; created_at: string };

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  let result: T & { error?: string };
  try {
    result = await response.json() as T & { error?: string };
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("The demo API returned an invalid response. Start the API server and try again.");
    }
    throw error;
  }
  if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
  return result;
}

const navItems = [
  { label: "Overview", icon: House },
  { label: "Transactions", icon: ArrowRight },
  { label: "Accounts", icon: Landmark },
];

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function App() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [dashboardError, setDashboardError] = useState("");
  const [adminUsers, setAdminUsers] = useState<AdminUser[] | null>(null);
  const [activeFilter, setActiveFilter] = useState("All activity");
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferMessage, setTransferMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [toAccountType, setToAccountType] = useState<"checking" | "savings">("checking");
  const [fromAccountId, setFromAccountId] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    apiRequest<Dashboard>("/api/me")
      .then(setDashboard)
      .catch((error: unknown) => {
        if (!(error instanceof Error) || error.message !== "Sign in to continue.") {
          setAuthError(error instanceof Error ? error.message : "Could not connect to the demo server.");
        }
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const transactions = dashboard?.transactions ?? [];
  const visibleTransactions = transactions.filter((transaction) => {
    const matchesFilter = activeFilter === "All activity" || transaction.direction === activeFilter.toLowerCase().replace(/s$/, "");
    const matchesQuery = `${transaction.name} ${transaction.detail}`.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesQuery;
  });
  const checkingAccount = dashboard?.accounts.find((account) => account.type === "checking");
  const savingsAccount = dashboard?.accounts.find((account) => account.type === "savings");
  const totalBalance = dashboard?.accounts.reduce((total, account) => total + account.balance_cents, 0) ?? 0;
  const displayName = dashboard?.user.email.split("@")[0] ?? "there";

  if (authLoading) {
    return <main className="auth-shell"><p className="auth-loading">Connecting to the Northstar demo ledger…</p></main>;
  }

  if (!dashboard) {
    return <main className="auth-shell">
      <section className="auth-card">
        <a className="brand auth-brand" href="#overview" aria-label="Northstar home">
          <span className="brand-mark"><Landmark size={19} strokeWidth={2.2} /></span>
          <span>northstar<span className="brand-period">.</span></span>
        </a>
        <p className="auth-kicker">DEMO LEDGER · NO REAL BANK CONNECTION</p>
        <h1>{authMode === "register" ? "Create your demo account" : "Welcome back"}</h1>
        <p className="auth-intro">Sign in to view sample balances and record transfers in the local demo ledger. No real funds move.</p>
        <form className="auth-form" onSubmit={submitAuth}>
          <label htmlFor="auth-email">Email address</label>
          <input id="auth-email" type="email" autoComplete="email" maxLength={254} required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
          <label htmlFor="auth-password">Password</label>
          <input id="auth-password" type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} minLength={authMode === "register" ? 12 : undefined} maxLength={128} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
          {authMode === "register" && <p className="password-help">Use at least 12 characters. Passwords are stored as salted hashes.</p>}
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          <button className="button button-primary auth-submit" type="submit">{authMode === "register" ? "Create demo account" : "Sign in"} <ArrowRight size={16} /></button>
        </form>
        <p className="auth-switch">{authMode === "register" ? "Already registered?" : "New to the demo?"} <button type="button" onClick={() => { setAuthMode(authMode === "register" ? "login" : "register"); setAuthError(""); }}>{authMode === "register" ? "Sign in" : "Create an account"}</button></p>
        <p className="auth-security"><ShieldCheck size={14} /> Password hashes only · sample data · no real payments</p>
      </section>
    </main>;
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    try {
      const path = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const result = await apiRequest<Dashboard>(path, {
        method: "POST",
        body: JSON.stringify({ email: authEmail, password: authPassword }),
      });
      setDashboard(result);
      setAuthPassword("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not sign in.");
    }
  }

  async function signOut() {
    try {
      await apiRequest<{ message: string }>("/api/auth/logout", { method: "POST" });
      setDashboard(null);
      setAuthMode("login");
      setAuthPassword("");
      setActiveFilter("All activity");
      setSearchQuery("");
      setAdminUsers(null);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  async function showAdminUsers() {
    try {
      const result = await apiRequest<{ users: AdminUser[] }>("/api/admin/users");
      setAdminUsers(result.users);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Could not load admin users.");
    }
  }

  async function submitDemoTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTransferMessage("");
    setTransferError("");
    setTransferBusy(true);
    try {
      const result = await apiRequest<Dashboard & { message: string }>("/api/transfers", {
        method: "POST",
        body: JSON.stringify({
          from_account_id: Number(fromAccountId),
          recipient_email: recipient,
          recipient_account_type: toAccountType,
          amount,
        }),
      });
      setDashboard(result);
      setTransferMessage(result.message);
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : "Could not record this demo transfer.");
    } finally {
      setTransferBusy(false);
    }
  }

  function closeTransfer() {
    setTransferOpen(false);
    setTransferMessage("");
    setTransferError("");
    setAmount("");
    setRecipient("");
    setToAccountType("checking");
    setFromAccountId("");
  }

  function openTransfer() {
    setTransferError("");
    setTransferMessage("");
    setFromAccountId(String(checkingAccount?.id ?? dashboard?.accounts[0]?.id ?? ""));
    setTransferOpen(true);
  }

  const navigation = (
    <>
      <p className="nav-label">WORKSPACE</p>
      <nav className="side-nav" aria-label="Main navigation">
        {navItems.map(({ label, icon: Icon }) => (
          <a
            className={`nav-link ${label === "Overview" ? "active" : ""}`}
            href={label === "Overview" ? "#overview" : `#${label.toLowerCase()}`}
            key={label}
            onClick={() => setMobileNavOpen(false)}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {label === "Transactions" && <span className="nav-count">{transactions.length}</span>}
          </a>
        ))}
      </nav>
    </>
  );

  return (
    <div className="app-shell" id="overview">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#overview" aria-label="Northstar home">
          <span className="brand-mark"><Landmark size={19} strokeWidth={2.2} /></span>
          <span>northstar<span className="brand-period">.</span></span>
        </a>
        {navigation}
        <div className="sidebar-bottom">
          <div className="security-note">
            <span className="security-icon"><ShieldCheck size={18} /></span>
          <div><strong>Sample data only</strong><span>No bank account connected</span></div>
          </div>
          <button className="profile-button" type="button" onClick={signOut} aria-label={`Sign out ${dashboard.user.email}`}>
            <span className="avatar">{displayName.slice(0, 2).toUpperCase()}</span>
            <span className="profile-copy"><strong>{dashboard.user.email}</strong><span>{dashboard.user.role === "admin" ? "Administrator" : "Demo account"}</span></span>
            <Ellipsis size={19} />
          </button>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Personal</span><span className="breadcrumb-divider">/</span><strong>Overview</strong></div>
          <div className="topbar-actions">
            {searchOpen && <input className="search-input" autoFocus aria-label="Search transactions" placeholder="Search activity..." value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />}
            <button className="icon-button" aria-label={searchOpen ? "Close search" : "Search"} onClick={() => { setSearchOpen(!searchOpen); setSearchQuery(""); }}><Search size={19} /></button>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={19} /><span /></button>
            {dashboard.user.role === "admin" && <button className="admin-button" onClick={showAdminUsers}>Admin users</button>}
            <span className="topbar-divider" />
            <button className="topbar-profile" type="button" onClick={signOut} aria-label="Sign out"><span className="avatar avatar-small">{displayName.slice(0, 2).toUpperCase()}</span></button>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow"><Sparkles size={14} /> SAMPLE DATA · DEMO LEDGER</p>
              <h1>Good morning, {displayName} <span>✦</span></h1>
              <p className="welcome-subtitle">Sample balances and transfers only. No real funds or bank accounts.</p>
            </div>
            <button className="button button-outline" onClick={() => window.print()}><Download size={16} /> Download report</button>
          </section>
          {dashboardError && <p className="auth-error dashboard-error" role="alert">{dashboardError}<button type="button" aria-label="Dismiss error" onClick={() => setDashboardError("")}><X size={14} /></button></p>}

          <section className="summary-grid" id="accounts" aria-label="Account overview">
            <article className="balance-card">
              <div className="balance-card-top"><span className="balance-label">TOTAL BALANCE</span><span className="balance-period"><span className="live-dot" /> All accounts</span></div>
              <div className="balance-amount">{money.format(totalBalance / 100)}</div>
              <div className="balance-change"><span className="change-pill"><ArrowUpRight size={14} /> Demo</span><span>sample balance · not real funds</span></div>
              <div className="balance-chart"><span className="demo-balance-note">Figures are stored in the local demo ledger only</span></div>
            </article>

            {checkingAccount && <article className="account-card">
              <div className="card-heading"><span className="account-icon checking"><Landmark size={18} /></span><span className="account-type">CHECKING</span><button aria-label="Checking account options" className="plain-icon"><Ellipsis size={19} /></button></div>
              <p className="account-name">{checkingAccount.label}</p>
              <p className="account-number">•••• •••• •••• {checkingAccount.number}</p>
              <div className="account-footer"><strong>{money.format(checkingAccount.balance_cents / 100)}</strong><span className="account-status"><span className="live-dot" /> Demo balance</span></div>
            </article>}

            {savingsAccount && <article className="account-card">
              <div className="card-heading"><span className="account-icon savings"><Sparkles size={18} /></span><span className="account-type">SAVINGS</span><button aria-label="Savings account options" className="plain-icon"><Ellipsis size={19} /></button></div>
              <p className="account-name">{savingsAccount.label}</p>
              <p className="account-number">•••• •••• •••• {savingsAccount.number}</p>
              <div className="account-footer"><strong>{money.format(savingsAccount.balance_cents / 100)}</strong><span className="interest-label">Demo balance</span></div>
            </article>}
          </section>

          <section className="content-grid">
            <article className="panel transactions-panel" id="transactions">
              <div className="panel-header">
              <div><h2>Recent activity</h2><p>Ledger entries across your demo accounts</p></div>
              </div>
              <div className="transaction-tabs" role="tablist" aria-label="Filter transactions">
                {["All activity", "Credits", "Debits"].map((filter) => (
                  <button className={`transaction-tab ${activeFilter === filter ? "selected" : ""}`} key={filter} onClick={() => setActiveFilter(filter)} role="tab" aria-selected={activeFilter === filter}>{filter}</button>
                ))}
              </div>
              <div className="transaction-list">
                {visibleTransactions.length ? visibleTransactions.map((transaction) => {
                  const Icon = transaction.direction === "credit" ? ArrowDownLeft : ArrowUpRight;
                  return <div className="transaction-row" key={transaction.id}>
                    <span className={`transaction-icon ${transaction.direction === "credit" ? "income-icon" : ""}`}><Icon size={17} strokeWidth={1.8} /></span>
                    <span className="transaction-copy"><strong>{transaction.name}</strong><span>{transaction.detail}</span></span>
                    <span className="transaction-date">{new Date(transaction.date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                    <strong className={`transaction-amount ${transaction.direction === "credit" ? "positive" : ""}`}>{transaction.direction === "credit" ? "+" : "−"}{money.format(transaction.amount_cents / 100)}</strong>
                  </div>;
                }) : <p className="empty-state">No matching transactions found.</p>}
              </div>
              {transactions.length > 20 && <div className="view-all">Showing the latest 20 entries</div>}
            </article>

            <aside className="right-column">
              <article className="panel quick-actions">
                <div className="panel-header compact-header"><div><h2>Quick actions</h2><p>Make moves in a moment</p></div></div>
                <button className="action-tile" onClick={openTransfer}><span className="action-icon transfer-action"><Send size={17} /></span><span><strong>Transfer money</strong><small>Between demo accounts</small></span><ArrowRight size={16} className="action-arrow" /></button>
                <button className="action-tile" onClick={openTransfer}><span className="action-icon add-action"><Plus size={18} /></span><span><strong>Pay someone</strong><small>Send to a demo user</small></span><ArrowRight size={16} className="action-arrow" /></button>
                <a className="action-tile" href="#accounts"><span className="action-icon account-action"><Landmark size={17} /></span><span><strong>Manage accounts</strong><small>View your accounts</small></span><ArrowRight size={16} className="action-arrow" /></a>
              </article>

              <article className="insight-card">
                <span className="insight-icon"><Sparkles size={17} /></span>
                <p className="insight-tag">DEMO LEDGER</p>
                <h3>Transfers stay in this demo.</h3>
                <p className="insight-copy">Credits and debits update sample balances in the local database. No real payment is sent.</p>
                <a href="#accounts">Review sample accounts <ArrowRight size={14} /></a>
                <span className="insight-decoration" aria-hidden="true">✳</span>
              </article>

              <div className="secure-caption"><ShieldCheck size={14} /> Demo only · no bank connection</div>
            </aside>
          </section>

          <footer className="page-footer"><span>© {new Date().getFullYear()} Northstar Financial</span><span className="demo-caption">Demo interface · No real accounts connected</span></footer>
        </div>
      </main>

      {transferOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTransfer(); }}>
        <section className="transfer-modal" role="dialog" aria-modal="true" aria-labelledby="transfer-title">
          <div className="modal-heading"><div><span className="modal-icon"><Send size={18} /></span><h2 id="transfer-title">Demo transfer</h2></div><button className="plain-icon" aria-label="Close transfer dialog" onClick={closeTransfer}><X size={20} /></button></div>
          <p className="modal-description">This only changes fictional balances in the local demo ledger. No money moves and no bank is contacted.</p>
          <form onSubmit={submitDemoTransfer}>
            <label htmlFor="from-account">From account</label>
            <select id="from-account" value={fromAccountId} onChange={(event) => setFromAccountId(event.target.value)} required>
              {dashboard.accounts.map((account) => <option value={account.id} key={account.id}>{account.label} ···· {account.number} · {money.format(account.balance_cents / 100)}</option>)}
            </select>
            <label htmlFor="recipient">Recipient&apos;s registered email</label>
            <input id="recipient" type="email" autoComplete="off" placeholder="demo-user@example.com" value={recipient} onChange={(event) => setRecipient(event.target.value)} required />
            <label htmlFor="to-account">To account</label>
            <select id="to-account" value={toAccountType} onChange={(event) => setToAccountType(event.target.value as "checking" | "savings")}>
              <option value="checking">Checking</option>
              <option value="savings">Savings</option>
            </select>
            <label htmlFor="amount">Amount</label>
            <div className="amount-input"><span>$</span><input id="amount" type="number" min="0.01" step="0.01" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div>
            <div className="transfer-from"><span>Ledger</span><strong>Local demo database only</strong></div>
            {transferError && <p className="transfer-message" role="alert">{transferError}</p>}
            {transferMessage && <p className="transfer-message success-message" role="status">{transferMessage}</p>}
            <button className="button button-primary submit-transfer" type="submit" disabled={transferBusy || Boolean(transferMessage)}>{transferBusy ? "Recording demo transfer…" : transferMessage ? "Demo transfer recorded" : "Record demo transfer"} <ArrowRight size={16} /></button>
            <p className="no-money-note"><ShieldCheck size={14} /> This operation cannot move real funds.</p>
          </form>
        </section>
      </div>}
      {adminUsers && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdminUsers(null); }}>
        <section className="transfer-modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-title">
          <div className="modal-heading"><div><span className="modal-icon"><ShieldCheck size={18} /></span><h2 id="admin-title">Admin users</h2></div><button className="plain-icon" aria-label="Close admin users" onClick={() => setAdminUsers(null)}><X size={20} /></button></div>
          <p className="modal-description">Account directory. Passwords and password hashes are never shown.</p>
          <div className="admin-user-list">{adminUsers.map((user) => <div className="admin-user-row" key={user.id}><span className="avatar avatar-small">{user.email.slice(0, 1).toUpperCase()}</span><span><strong>{user.email}</strong><small>{user.role}</small></span></div>)}</div>
        </section>
      </div>}
  category: string;
  date: string;
  amount: number;
  initials: string;
  color: string;
  direction: "in" | "out";
};

const initialTransactions: Transaction[] = [
  {
    id: 1,
    name: "Whole Foods Market",
    category: "Groceries",
    date: "Today, 10:42 AM",
    amount: 68.42,
    initials: "W",
    color: "mint",
    direction: "out",
  },
  {
    id: 2,
    name: "Acme Studio",
    category: "Salary",
    date: "Today, 9:15 AM",
    amount: 4250,
    initials: "A",
    color: "lavender",
    direction: "in",
  },
  {
    id: 3,
    name: "Blue Bottle Coffee",
    category: "Dining",
    date: "Yesterday",
    amount: 12.5,
    initials: "B",
    color: "peach",
    direction: "out",
  },
  {
    id: 4,
    name: "Uber",
    category: "Transport",
    date: "Yesterday",
    amount: 24.8,
    initials: "U",
    color: "blue",
    direction: "out",
  },
  {
    id: 5,
    name: "Netflix",
    category: "Subscriptions",
    date: "Jun 12, 2025",
    amount: 15.99,
    initials: "N",
    color: "rose",
    direction: "out",
  },
];

const navItems: { label: Section; icon: typeof LayoutDashboard }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Transactions", icon: ArrowLeftRight },
  { label: "Accounts", icon: Wallet },
  { label: "Cards", icon: CreditCard },
  { label: "Insights", icon: TrendingUp },
];

const sectionDescriptions: Record<Section, string> = {
  Overview: "Here’s what’s happening with your money.",
  Transactions: "A clear view of the money moving in and out.",
  Accounts: "All your balances, together in one place.",
  Cards: "Your cards, ready whenever you are.",
  Insights: "Small patterns that make a big difference.",
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function formatAmount(amount: number) {
  return currency.format(amount);
}

function ActivityTable({
  transactions,
  onExport,
}: {
  transactions: Transaction[];
  onExport: () => void;
}) {
  return (
    <section className="panel activity-panel">
      <div className="panel-heading">
        <div>
          <h2>Recent activity</h2>
          <p>Your latest account movements</p>
        </div>
        <button className="text-button" onClick={onExport} type="button">
          <Download size={16} />
          Export
        </button>
      </div>
      <div className="transactions-table">
        <div className="table-row table-header">
          <span>Transaction</span>
          <span>Category</span>
          <span>Date</span>
          <span className="amount-cell">Amount</span>
        </div>
        {transactions.length ? (
          transactions.map((transaction) => (
            <div className="table-row" key={transaction.id}>
              <div className="merchant-cell">
                <span className={`merchant-mark ${transaction.color}`}>
                  {transaction.initials}
                </span>
                <span className="merchant-name">{transaction.name}</span>
              </div>
              <span className="category-cell">{transaction.category}</span>
              <span className="date-cell">{transaction.date}</span>
              <span
                className={`amount-cell ${
                  transaction.direction === "in" ? "positive" : ""
                }`}
              >
                {transaction.direction === "in" ? "+" : "−"}
                {formatAmount(transaction.amount)}
              </span>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <Search size={20} />
            <span>No transactions match your search.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function SpendingChart() {
  const bars = [38, 54, 45, 70, 58, 83, 62, 49, 74, 91, 67, 78];
  return (
    <div className="chart-area" aria-label="Monthly cash flow chart">
      <div className="chart-grid">
        <span>$8k</span>
        <span>$6k</span>
        <span>$4k</span>
        <span>$2k</span>
      </div>
      <div className="chart-bars">
        {bars.map((height, index) => (
          <div className="bar-pair" key={index}>
            <span className="bar income-bar" style={{ height: `${height}%` }} />
            <span
              className="bar expense-bar"
              style={{ height: `${Math.max(14, height * 0.53)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="chart-months" aria-hidden="true">
        <span>Jan</span>
        <span>Feb</span>
        <span>Mar</span>
        <span>Apr</span>
        <span>May</span>
        <span>Jun</span>
      </div>
    </div>
  );
}

function Overview({
  transactions,
  onExport,
}: {
  transactions: Transaction[];
  onExport: () => void;
}) {
  const [balanceVisible, setBalanceVisible] = useState(true);
  return (
    <>
      <div className="overview-grid">
        <section className="balance-card">
          <div className="balance-topline">
            <span className="eyebrow light-eyebrow">Total balance</span>
            <button
              aria-label={balanceVisible ? "Hide balance" : "Show balance"}
              className="icon-button balance-eye"
              onClick={() => setBalanceVisible(!balanceVisible)}
              type="button"
            >
              {balanceVisible ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </div>
          <div className="balance-amount">
            {balanceVisible ? "$24,680.50" : "••••••••"}
          </div>
          <div className="balance-meta">
            <span className="balance-change">
              <TrendingUp size={14} /> 8.2%
            </span>
            <span>vs. last month</span>
          </div>
          <div className="balance-actions">
            <button className="primary-light-button" type="button">
              <Plus size={16} /> Add money
            </button>
            <button className="outline-light-button" type="button">
              <ArrowUpRight size={16} /> Transfer
            </button>
          </div>
          <div className="balance-decoration decoration-one" />
          <div className="balance-decoration decoration-two" />
        </section>

        <section className="panel cashflow-panel">
          <div className="panel-heading">
            <div>
              <h2>Cash flow</h2>
              <p>Income and spending over time</p>
            </div>
            <button className="select-button" type="button">
              Last 6 months <ChevronDown size={15} />
            </button>
          </div>
          <div className="cashflow-totals">
            <div>
              <span className="eyebrow">Income</span>
              <strong>$8,420.00</strong>
            </div>
            <div>
              <span className="eyebrow">Spending</span>
              <strong>$3,218.45</strong>
            </div>
            <div className="chart-legend">
              <span><i className="legend-dot income-dot" /> Income</span>
              <span><i className="legend-dot expense-dot" /> Spending</span>
            </div>
          </div>
          <SpendingChart />
        </section>
      </div>

      <div className="content-grid">
        <section className="panel accounts-panel">
          <div className="panel-heading">
            <div>
              <h2>Your accounts</h2>
              <p>Balances across your accounts</p>
            </div>
            <button className="icon-button subtle-icon-button" type="button" aria-label="More account options">
              <MoreHorizontal size={20} />
            </button>
          </div>
          <div className="account-row">
            <span className="account-icon checking-icon"><Wallet size={18} /></span>
            <span className="account-copy"><strong>Everyday Checking</strong><small>•• 4829 · Checking</small></span>
            <strong className="account-balance">$8,420.50</strong>
          </div>
          <div className="account-row">
            <span className="account-icon savings-icon"><Sparkles size={18} /></span>
            <span className="account-copy"><strong>Rainy Day Savings</strong><small>•• 1093 · Savings</small></span>
            <strong className="account-balance">$16,260.00</strong>
          </div>
          <button className="add-account-button" type="button">
            <Plus size={16} /> Add an account
          </button>
        </section>
        <ActivityTable transactions={transactions.slice(0, 4)} onExport={onExport} />
      </div>
    </>
  );
}

function AccountsPage() {
  return (
    <section className="panel page-panel">
      <div className="panel-heading">
        <div><h2>All accounts</h2><p>Balances across your SecureBank accounts</p></div>
        <button className="outline-button" type="button"><Plus size={16} /> Add account</button>
      </div>
      <div className="account-detail-grid">
        <article className="account-detail-card checking-detail">
          <span className="account-icon checking-icon"><Wallet size={18} /></span>
          <span className="eyebrow">CHECKING · •• 4829</span>
          <h3>Everyday Checking</h3>
          <strong>$8,420.50</strong>
          <span className="account-caption">Available balance</span>
          <span className="account-card-footer">Routing number <b>•••• 0214</b></span>
        </article>
        <article className="account-detail-card savings-detail">
          <span className="account-icon savings-icon"><Sparkles size={18} /></span>
          <span className="eyebrow">SAVINGS · •• 1093</span>
          <h3>Rainy Day Savings</h3>
          <strong>$16,260.00</strong>
          <span className="account-caption">4.25% APY · Interest-earning</span>
          <span className="account-card-footer">Interest earned this year <b>$286.41</b></span>
        </article>
      </div>
      <div className="account-security-note"><ShieldCheck size={18} /><span>Your accounts are protected with 24/7 monitoring and FDIC insurance.</span></div>
    </section>
  );
}

function CardsPage() {
  return (
    <section className="panel page-panel">
      <div className="panel-heading">
        <div><h2>Your cards</h2><p>Manage your SecureBank cards</p></div>
        <button className="outline-button" type="button"><Plus size={16} /> Request a card</button>
      </div>
      <div className="cards-layout">
        <div className="debit-card">
          <div className="debit-card-top"><span className="brand-mark">s.</span><span>VISA</span></div>
          <span className="card-chip" />
          <span className="card-number">•••• &nbsp;•••• &nbsp;•••• &nbsp;4829</span>
          <div className="debit-card-bottom"><span>JAMIE MORGAN</span><span>DEBIT</span></div>
          <span className="card-glow" />
        </div>
        <div className="card-info">
          <span className="eyebrow">EVERYDAY DEBIT</span>
          <h3>Everyday Checking</h3>
          <p>Use your card anywhere Visa is accepted. Your card is active and ready to use.</p>
          <div className="card-status"><i /> Active</div>
          <button className="outline-button" type="button"><Settings size={16} /> Card settings</button>
        </div>
      </div>
    </section>
  );
}

function InsightsPage() {
  return (
    <div className="insights-layout">
      <section className="panel insight-main">
        <div className="panel-heading">
          <div><h2>Your cash flow</h2><p>Understand where your money goes</p></div>
          <button className="select-button" type="button">This year <ChevronDown size={15} /></button>
        </div>
        <div className="insight-highlight"><span className="insight-badge"><TrendingUp size={17} /></span><span><strong>You’re saving more this month</strong><small>Your spending is down 12% compared to May.</small></span></div>
        <SpendingChart />
      </section>
      <section className="panel categories-panel">
        <div className="panel-heading"><div><h2>Top categories</h2><p>Your spending this month</p></div></div>
        {[
          ["Home & bills", "$1,240.00", "46%", "category-purple"],
          ["Food & dining", "$684.50", "31%", "category-blue"],
          ["Transport", "$310.20", "16%", "category-green"],
          ["Other", "$184.25", "7%", "category-orange"],
        ].map(([label, amount, width, color]) => (
          <div className="category-item" key={label}>
            <div><strong>{label}</strong><span>{amount}</span></div>
            <span className="category-track"><i className={color} style={{ width }} /></span>
          </div>
        ))}
      </section>
    </div>
  );
}

function App() {
  const [activeSection, setActiveSection] = useState<Section>("Overview");
  const [search, setSearch] = useState("");
  const [transactions] = useState(initialTransactions);
  const filteredTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return transactions;
    return transactions.filter((transaction) =>
      `${transaction.name} ${transaction.category}`.toLowerCase().includes(term),
    );
  }, [search, transactions]);

  function exportTransactions() {
    const csvRows = [
      ["Transaction", "Category", "Date", "Amount", "Direction"],
      ...filteredTransactions.map((transaction) => [
        transaction.name,
        transaction.category,
        transaction.date,
        transaction.amount.toFixed(2),
        transaction.direction,
      ]),
    ];
    const csv = csvRows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "securebank-transactions.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const pageContent = () => {
    if (activeSection === "Accounts") return <AccountsPage />;
    if (activeSection === "Cards") return <CardsPage />;
    if (activeSection === "Insights") return <InsightsPage />;
    if (activeSection === "Transactions") {
      return <ActivityTable transactions={filteredTransactions} onExport={exportTransactions} />;
    }
    return <Overview transactions={filteredTransactions} onExport={exportTransactions} />;
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setActiveSection("Overview")}>
          <span className="brand-mark">s.</span><span>secure<span className="brand-light">bank</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button
              className={`nav-item ${activeSection === label ? "active" : ""}`}
              key={label}
              onClick={() => setActiveSection(label)}
              type="button"
            >
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {label === "Transactions" && <span className="nav-count">5</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-help">
          <span className="help-icon"><CircleHelp size={17} /></span>
          <span><strong>Need a hand?</strong><small>We’re here 24/7</small></span>
          <ArrowUpRight size={15} />
        </div>
        <button className="profile-button" type="button">
          <span className="profile-avatar">JM</span>
          <span className="profile-copy"><strong>Jamie Morgan</strong><small>Personal account</small></span>
          <MoreHorizontal size={19} />
        </button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{activeSection}</strong></div>
          <div className="topbar-actions">
            <label className="search-field">
              <Search size={17} />
              <input
                aria-label="Search transactions"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search anything..."
                value={search}
              />
              <kbd>⌘ K</kbd>
            </label>
            <button aria-label="Notifications" className="icon-button notification-button" type="button">
              <Bell size={19} /><i />
            </button>
            <span className="topbar-divider" />
            <button aria-label="Sign out" className="icon-button logout-button" type="button"><LogOut size={18} /></button>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div><span className="eyebrow">{activeSection === "Overview" ? "MONDAY, JUNE 16, 2025" : "SECUREBANK"}</span><h1>{activeSection === "Overview" ? "Good morning, Jamie" : activeSection}</h1><p>{sectionDescriptions[activeSection]}</p></div>
            <div className="page-heading-actions">
              <span className="secure-pill"><ShieldCheck size={15} /> FDIC insured</span>
              {activeSection === "Overview" && <button className="date-button" type="button">This month <ChevronDown size={15} /></button>}
            </div>
          </div>
          {pageContent()}
          <footer className="page-footer"><span>© 2025 SecureBank Financial, Member FDIC</span><span><ShieldCheck size={13} /> Your data is encrypted and secure</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
