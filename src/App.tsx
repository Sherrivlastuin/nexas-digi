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
    </div>
  );
}

export default App;
