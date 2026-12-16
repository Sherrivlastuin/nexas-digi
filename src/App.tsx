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
