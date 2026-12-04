import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Sun,
  Moon,
  LayoutDashboard,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Target,
  Settings2,
  Wallet,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { useExpenses } from './hooks/useExpenses';
import {
  today,
  addDays,
  previousMonth,
  scopedTransactions,
  addMonths,
  daysBetween,
  categorySpend,
  elapsedDays,
  newId,
  priorWindow,
  summarize,
  rupees,
  daysInMonth,
  attributedDate,
} from './lib/finance';
import { EXPENSE_CATEGORIES, type Transaction, type AccountingView } from './types/finance';
import OverviewSummary from './components/overview/OverviewSummary';
import CategoryBreakdown from './components/overview/CategoryBreakdown';
import UpcomingBills from './components/overview/UpcomingBills';
import RecentActivity from './components/overview/RecentActivity';
import AnalyticsCharts, { ComparisonChart } from './components/AnalyticsCharts';
import TransactionModal from './components/TransactionModal';
import TransactionLedger from './components/TransactionLedger';
type Page = 'overview' | 'transactions' | 'insights' | 'budgets' | 'settings';
const pages: [Page, typeof LayoutDashboard][] = [
  ['overview', LayoutDashboard],
  ['transactions', ArrowLeftRight],
  ['insights', ChartNoAxesCombined],
  ['budgets', Target],
  ['settings', Settings2],
];
/** Phone tab bar: four pages with Add in the middle. Settings is the gear in the header. */
const mobileTabs: (Page | 'add')[] = ['overview', 'transactions', 'add', 'insights', 'budgets'];

export default function App() {
  const {
    transactions,
    preferences,
    loading,
    error,
    clearError,
    upsert,
    remove,
    updatePreferences,
    restore,
  } = useExpenses();
  const [page, setPage] = useState<Page>('overview');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [rangeMode, setRangeMode] = useState(false);
  const [start, setStart] = useState(today().slice(0, 7) + '-01');
  const [end, setEnd] = useState(today());
  const [context, setContext] = useState<'all' | 'personal' | 'business'>('all');
  const [budgetInput, setBudgetInput] = useState('');
  const [budgetMessage, setBudgetMessage] = useState('');
  const [limitInputs, setLimitInputs] = useState<Record<string, string>>({});
  const [limitMessage, setLimitMessage] = useState('');
  const view = preferences.accountingView;
  const from = rangeMode ? start : `${month}-01`;
  const to = rangeMode ? end : `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const validRange = from <= to;
  const scoped = useMemo(
    () => (validRange ? scopedTransactions(transactions, from, to, view, context) : []),
    [transactions, from, to, view, context, validRange],
  );
  const summary = useMemo(() => summarize(scoped), [scoped]);
  // Compare like-for-like: if the period is still running, the prior period is cut to the same number of days.
  const prior = useMemo(() => priorWindow(from, to, today(), !rangeMode), [from, to, rangeMode]);
  const prev = useMemo(
    () => summarize(scopedTransactions(transactions, prior.start, prior.end, view, context)),
    [transactions, prior, view, context],
  );
  const remaining = preferences.monthlyBudgetPaise - summary.netSpend;
  const days = Math.max(1, daysBetween(from, to));
  const elapsed = elapsedDays(from, to, today());
  const forecast = elapsed > 0 ? Math.round((summary.netSpend / elapsed) * days) : null;
  const spendByCategory = useMemo(() => categorySpend(scoped, transactions), [scoped, transactions]);
  const shortDate = (d: string, withYear = false) =>
    new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
    });
  const periodLabel = rangeMode
    ? `${shortDate(from)} – ${shortDate(to, true)}`
    : new Date(`${month}-01T12:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  // Includes overdue items: a missed payment should stay visible, not silently disappear.
  const recurring = transactions
    .filter((t) => t.type === 'expense' && t.recurring && t.nextDueDate)
    .sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''));
  const contextTransactions = useMemo(
    () => (context === 'all' ? transactions : transactions.filter((t) => t.context === context)),
    [transactions, context],
  );
  const heatmap = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of scoped)
      if (t.type === 'expense') {
        const key = attributedDate(t, transactions, view);
        totals.set(key, (totals.get(key) ?? 0) + t.amountPaise);
      }
    const cells = Array.from({ length: days }, (_, i) => {
      const key = addDays(from, i);
      return { key, value: totals.get(key) ?? 0 };
    });
    // Scale against the busiest day, not the single largest transaction.
    const max = Math.max(1, ...cells.map((c) => c.value));
    return { cells, max };
  }, [scoped, transactions, view, from, days]);
  /** Records this occurrence as a new expense dated today and moves the reminder to the next month. */
  const markRecurringPaid = async (t: Transaction) => {
    if (!t.nextDueDate) return;
    if (!window.confirm(`Record “${t.description}” (${rupees(t.amountPaise)}) as paid today?`)) return;
    const now = new Date().toISOString();
    await upsert({
      ...t,
      id: newId(),
      date: today(),
      recurring: true,
      nextDueDate: addMonths(t.nextDueDate, 1),
      linkedExpenseId: undefined,
      createdAt: now,
      updatedAt: now,
    });
    await upsert({ ...t, recurring: false, nextDueDate: undefined, updatedAt: now });
  };
  const modalOpen = useRef(false);
  modalOpen.current = modal;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
  }, [preferences.theme]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // Don't wipe a form that is already open (e.g. mid-edit).
        if (modalOpen.current) return;
        setEditing(null);
        setModal(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(
    () => setBudgetInput(String(preferences.monthlyBudgetPaise / 100)),
    [preferences.monthlyBudgetPaise],
  );
  const openNew = () => {
    setEditing(null);
    setModal(true);
  };
  const edit = (t: Transaction) => {
    setEditing(t);
    setModal(true);
  };
  const setPref = (patch: Partial<typeof preferences>) =>
    void updatePreferences({ ...preferences, ...patch });
  useEffect(() => {
    const limits = preferences.categoryBudgets ?? {};
    setLimitInputs(Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, String(v / 100)])));
  }, [preferences.categoryBudgets]);
  const saveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, number> = {};
    for (const [name, raw] of Object.entries(limitInputs)) {
      if (raw.trim() === '') continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        setLimitMessage(`Enter a valid amount for ${name}`);
        return;
      }
      if (n > 0) next[name] = Math.round(n * 100);
    }
    try {
      await updatePreferences({ ...preferences, categoryBudgets: next });
      setLimitMessage('Category limits saved');
    } catch (err) {
      setLimitMessage((err as Error).message);
    }
  };
  const limitsTotalPaise = Object.values(limitInputs).reduce(
    (s, v) => s + (Number(v) > 0 ? Math.round(Number(v) * 100) : 0),
    0,
  );
  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(budgetInput);
    if (!Number.isFinite(n) || n < 0 || !Number.isSafeInteger(Math.round(n * 100))) {
      setBudgetMessage('Enter a valid non-negative budget');
      return;
    }
    try {
      await updatePreferences({ ...preferences, monthlyBudgetPaise: Math.round(n * 100) });
      setBudgetMessage('Budget saved');
    } catch (e) {
      setBudgetMessage((e as Error).message);
    }
  };
  const heading =
    page === 'overview'
      ? 'Your financial pulse'
      : page === 'transactions'
        ? 'All transactions'
        : page === 'insights'
          ? 'Financial intelligence'
          : page === 'budgets'
            ? 'Budget & commitments'
            : 'Settings & data';
  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100">
      <div className="lg:flex max-w-[1600px] mx-auto">
        <aside
          className={`hidden lg:block lg:sticky lg:top-0 lg:h-screen lg:w-64 shrink-0 bg-white dark:bg-[#101012] border-r border-zinc-200 dark:border-zinc-800 p-5`}
        >
          <div className="flex items-center gap-3 px-2 mb-10">
            <div className="w-10 h-10 bg-teal-700 text-white rounded-xl grid place-items-center">
              <Wallet size={21} />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight leading-none">
                artha<span className="text-teal-600">.</span>
              </h1>
              <p className="muted text-[11px] mt-1">Clarity for every rupee</p>
            </div>
          </div>
          <p className="eyebrow px-3 mb-3">Workspace</p>
          <nav aria-label="Primary navigation" className="space-y-1">
            {pages.map(([p, Icon]) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                aria-current={page === p ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-3 text-sm rounded-xl capitalize text-left font-semibold ${page === p ? 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300' : 'muted hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
              >
                <Icon size={18} />
                {p}
              </button>
            ))}
          </nav>
          <div className="mt-10 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800">
            <p className="font-semibold text-sm">Private by design</p>
            <p className="muted text-xs mt-2 leading-relaxed">
              Your transactions stay in this browser. Export backups regularly to protect them.
            </p>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 md:px-7 xl:px-10 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-12">
          <header className="py-4 lg:py-5 flex gap-3 justify-between items-center border-b border-zinc-200 dark:border-zinc-800 mb-5 lg:mb-7">
            <div className="flex items-center gap-3 min-w-0">
              <div className="lg:hidden w-9 h-9 shrink-0 bg-teal-700 text-white rounded-xl grid place-items-center">
                <Wallet size={19} />
              </div>
              <div className="min-w-0">
                <p className="eyebrow hidden lg:block">Your personal money workspace</p>
                <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight truncate">{heading}</h2>
              </div>
            </div>
            <div className="flex gap-2 items-center shrink-0">
              <button
                className="btn-outline !px-3"
                aria-label="Toggle color theme"
                title="Toggle theme"
                onClick={() => setPref({ theme: preferences.theme === 'light' ? 'dark' : 'light' })}
              >
                {preferences.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
              </button>
              <button
                className={`lg:hidden btn-outline !px-3 ${page === 'settings' ? '!border-teal-600 !bg-teal-50 dark:!bg-teal-950' : ''}`}
                aria-label="Settings"
                aria-current={page === 'settings' ? 'page' : undefined}
                onClick={() => setPage('settings')}
              >
                <Settings2 size={18} />
              </button>
              <div className="hidden lg:block">
                <button className="btn-primary" onClick={openNew}>
                  <Plus size={17} /> Add transaction
                </button>
              </div>
            </div>
          </header>
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-200"
            >
              <span>{error}</span>
              <button onClick={clearError} className="underline">
                Dismiss
              </button>
            </div>
          )}
          {loading ? (
            <div className="py-20 text-center muted">Loading your local finances…</div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 sm:gap-3 items-center justify-between mb-5 lg:mb-6">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {!rangeMode && (
                    <div className="flex items-center gap-1 flex-1 sm:flex-none">
                      <button
                        className="btn-outline !px-2.5 !py-2"
                        aria-label="Previous month"
                        onClick={() => setMonth(previousMonth(month))}
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <label className="flex-1 sm:flex-none">
                        <span className="sr-only">Month</span>
                        <input
                          aria-label="Select month"
                          type="month"
                          className="field sm:!w-auto !py-2 text-center"
                          value={month}
                          onChange={(e) => e.target.value && setMonth(e.target.value)}
                        />
                      </label>
                      <button
                        className="btn-outline !px-2.5 !py-2"
                        aria-label="Next month"
                        onClick={() => setMonth(addMonths(`${month}-01`, 1).slice(0, 7))}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  )}
                  {rangeMode && (
                    <div className="flex items-center gap-2 flex-1 sm:flex-none">
                      <CalendarDays size={16} className="muted shrink-0" />
                      <input
                        aria-label="Start date"
                        type="date"
                        className="field sm:!w-auto !py-2 min-w-0"
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                      />
                      <span className="muted text-xs">to</span>
                      <input
                        aria-label="End date"
                        type="date"
                        className="field sm:!w-auto !py-2 min-w-0"
                        value={end}
                        onChange={(e) => setEnd(e.target.value)}
                      />
                    </div>
                  )}
                  <label className="flex items-center gap-2 text-xs font-semibold whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={rangeMode}
                      onChange={(e) => setRangeMode(e.target.checked)}
                    />
                    Custom range
                  </label>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <select
                    aria-label="Financial context"
                    className="field sm:!w-auto !py-2 text-sm"
                    value={context}
                    onChange={(e) => setContext(e.target.value as typeof context)}
                  >
                    <option value="all">Personal + Business</option>
                    <option value="personal">Personal only</option>
                    <option value="business">Business only</option>
                  </select>
                  {/* Rarely changed; on phones it lives in Settings to keep this row short. */}
                  <select
                    aria-label="Accounting view"
                    className="field !w-auto !py-2 text-sm hidden sm:block"
                    value={view}
                    onChange={(e) => setPref({ accountingView: e.target.value as AccountingView })}
                  >
                    <option value="cash">Cash-date view</option>
                    <option value="adjusted">Adjusted spending view</option>
                  </select>
                </div>
              </div>
              {!validRange ? (
                <p className="panel p-5 text-red-600">Start date must not be after end date.</p>
              ) : (
                <>
                  {transactions.length === 0 && (
                    <div className="panel p-6 mb-6 border-teal-200 dark:border-teal-900 bg-teal-50/50 dark:bg-teal-950/20">
                      <p className="eyebrow text-teal-700">Welcome to Artha</p>
                      <h3 className="text-xl font-extrabold mt-2">Start with your first transaction.</h3>
                      <p className="muted text-sm mt-2 max-w-2xl">
                        Record a purchase, income payment, or refund. Artha will automatically build your
                        financial picture. Set a monthly budget, then export a JSON backup regularly.
                      </p>
                      <button onClick={openNew} className="btn-primary mt-4">
                        <Plus size={16} /> Add your first entry
                      </button>
                    </div>
                  )}
                  {page === 'overview' && (
                    <div className="space-y-5">
                      <OverviewSummary
                        periodLabel={periodLabel}
                        summary={summary}
                        previous={prev}
                        partialComparison={prior.partial}
                        budgetPaise={preferences.monthlyBudgetPaise}
                        elapsed={elapsed}
                        days={days}
                        forecast={forecast}
                        onSetBudget={() => setPage('budgets')}
                      />
                      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4 items-start">
                        <CategoryBreakdown
                          spend={spendByCategory}
                          limits={preferences.categoryBudgets ?? {}}
                          onManage={() => setPage('budgets')}
                        />
                        <UpcomingBills
                          bills={recurring}
                          onMarkPaid={(t) => void markRecurringPaid(t).catch(() => undefined)}
                          onViewAll={() => setPage('budgets')}
                        />
                      </div>
                      <AnalyticsCharts
                        transactions={scoped}
                        all={transactions}
                        start={from}
                        end={to}
                        view={view}
                        budget={preferences.monthlyBudgetPaise}
                        showCategories={false}
                      />
                      <RecentActivity
                        transactions={scoped}
                        onEdit={edit}
                        onAdd={openNew}
                        onViewAll={() => setPage('transactions')}
                      />
                    </div>
                  )}
                  {page === 'transactions' && (
                    <TransactionLedger
                      transactions={scoped}
                      all={transactions}
                      preferences={preferences}
                      onEdit={edit}
                      onDelete={remove}
                      onRestore={restore}
                    />
                  )}
                  {page === 'insights' && (
                    <div className="space-y-5">
                      <ComparisonChart transactions={contextTransactions} all={transactions} view={view} />
                      <AnalyticsCharts
                        transactions={scoped}
                        all={transactions}
                        start={from}
                        end={to}
                        view={view}
                        budget={preferences.monthlyBudgetPaise}
                      />
                      <div className="grid md:grid-cols-2 gap-4">
                        <section className="panel p-5">
                          <h3 className="section-title">Payment methods</h3>
                          <p className="muted text-sm mb-5">Gross expenses by payment channel</p>
                          {Object.entries(
                            scoped
                              .filter((t) => t.type === 'expense')
                              .reduce<Record<string, number>>((a, t) => {
                                a[t.paymentMode] = (a[t.paymentMode] ?? 0) + t.amountPaise;
                                return a;
                              }, {}),
                          )
                            .sort((a, b) => b[1] - a[1])
                            .map(([name, v]) => (
                              <div
                                key={name}
                                className="flex justify-between text-sm py-2 border-b border-zinc-100 dark:border-zinc-800"
                              >
                                <span>{name}</span>
                                <span className="number font-semibold">{rupees(v)}</span>
                              </div>
                            ))}
                          {!scoped.some((t) => t.type === 'expense') && (
                            <p className="muted text-sm">No expense data yet.</p>
                          )}
                        </section>
                        <section className="panel p-5">
                          <h3 className="section-title">Income sources</h3>
                          <p className="muted text-sm mb-5">Income breakdown by category</p>
                          {Object.entries(
                            scoped
                              .filter((t) => t.type === 'income')
                              .reduce<Record<string, number>>((a, t) => {
                                a[t.category] = (a[t.category] ?? 0) + t.amountPaise;
                                return a;
                              }, {}),
                          )
                            .sort((a, b) => b[1] - a[1])
                            .map(([name, v]) => (
                              <div
                                key={name}
                                className="flex justify-between text-sm py-2 border-b border-zinc-100 dark:border-zinc-800"
                              >
                                <span>{name}</span>
                                <span className="number font-semibold">{rupees(v)}</span>
                              </div>
                            ))}
                          {!scoped.some((t) => t.type === 'income') && (
                            <p className="muted text-sm">No income data yet.</p>
                          )}
                        </section>
                      </div>
                      <section className="panel p-5">
                        <h3 className="section-title">Daily spending activity</h3>
                        <p className="muted text-sm mb-4">Gross expense intensity for the selected period</p>
                        <div className="flex flex-wrap gap-1.5">
                          {heatmap.cells.map(({ key, value }) => (
                            <div
                              key={key}
                              title={`${key}: ${rupees(value)}`}
                              aria-label={`${key}: ${rupees(value)}`}
                              className={`w-7 h-7 rounded-md border border-zinc-200/40 dark:border-zinc-800 ${value === 0 ? 'bg-zinc-200 dark:bg-zinc-800' : ''}`}
                              style={
                                value === 0
                                  ? undefined
                                  : {
                                      background: `rgba(13,148,136,${0.2 + 0.8 * Math.min(1, value / heatmap.max)})`,
                                    }
                              }
                            />
                          ))}
                        </div>
                      </section>
                    </div>
                  )}
                  {page === 'budgets' && (
                    <div className="grid lg:grid-cols-2 gap-4">
                      <section className="panel p-6">
                        <h3 className="section-title">Monthly spending limit</h3>
                        <p className="muted text-sm mt-1">
                          One overall monthly budget. Negative net spend is allowed.
                        </p>
                        <form className="mt-5 space-y-3" onSubmit={saveBudget}>
                          <label className="text-sm font-semibold">
                            Monthly budget (₹)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="field mt-2"
                              value={budgetInput}
                              onChange={(e) => setBudgetInput(e.target.value)}
                            />
                          </label>
                          <button className="btn-primary" type="submit">
                            Save budget
                          </button>
                          {budgetMessage && (
                            <p role="status" className="text-sm text-teal-700">
                              {budgetMessage}
                            </p>
                          )}
                        </form>
                        <div className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-3">
                          <div className="flex justify-between text-sm">
                            <span className="muted">Net spend</span>
                            <strong className="number">{rupees(summary.netSpend)}</strong>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="muted">Remaining</span>
                            <strong className="number">{rupees(remaining)}</strong>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="muted">
                              Daily allowance ({rangeMode ? `${days}-day range` : 'this month'})
                            </span>
                            <strong className="number">
                              {rupees(Math.round(preferences.monthlyBudgetPaise / days))}
                            </strong>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="muted">Projected period spend</span>
                            <strong className="number">
                              {forecast === null ? 'Not available' : rupees(forecast)}
                            </strong>
                          </div>
                        </div>
                        <p className="muted text-xs mt-5">
                          For custom date ranges, the monthly budget is displayed as a reference target for
                          the selected period. Forecasts use the selected period's elapsed days.
                        </p>
                      </section>
                      <section className="panel p-6">
                        <h3 className="section-title">Recurring commitments</h3>
                        <p className="muted text-sm mt-1 mb-5">
                          Payments you marked as recurring, soonest first
                        </p>
                        {recurring.length === 0 ? (
                          <p className="muted text-sm">
                            No recurring payments yet. Mark an expense as recurring and enter its next
                            expected payment date.
                          </p>
                        ) : (
                          recurring.map((t) => (
                            <div
                              key={t.id}
                              className="flex justify-between gap-3 py-3 border-b border-zinc-100 dark:border-zinc-800"
                            >
                              <div>
                                <p className="font-semibold text-sm">
                                  {t.description}
                                  {(t.nextDueDate ?? '') < today() && (
                                    <span className="ml-2 rounded-md bg-red-50 dark:bg-red-950 px-1.5 py-0.5 text-[11px] font-bold text-red-700 dark:text-red-300">
                                      Overdue
                                    </span>
                                  )}
                                </p>
                                <p className="muted text-xs">
                                  Due {t.nextDueDate} · {t.paymentMode}
                                </p>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <span className="number font-bold text-sm">{rupees(t.amountPaise)}</span>
                                <button
                                  className="btn-outline !px-2.5 !py-1.5 !text-xs"
                                  onClick={() => void markRecurringPaid(t).catch(() => undefined)}
                                >
                                  Mark paid
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                        <p className="muted text-xs mt-5">
                          “Mark paid” records the payment as a new expense dated today and moves the reminder
                          to the following month. Artha never charges you or creates entries on its own.
                        </p>
                      </section>
                      <section className="panel p-6 lg:col-span-2">
                        <h3 className="section-title">Category limits</h3>
                        <p className="muted text-sm mt-1">
                          Optional monthly limits. Leave a category blank for no limit. Overview flags
                          categories that are close to or over their limit.
                        </p>
                        <form className="mt-5" onSubmit={saveLimits}>
                          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-3">
                            {EXPENSE_CATEGORIES.map((c) => (
                              <label key={c} className="flex items-center justify-between gap-3 text-sm">
                                <span className="font-medium">
                                  {c}
                                  {(spendByCategory[c] ?? 0) !== 0 && (
                                    <span className="block muted text-xs number">
                                      {rupees(spendByCategory[c])} this period
                                    </span>
                                  )}
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="decimal"
                                  placeholder="No limit"
                                  aria-label={`${c} monthly limit in rupees`}
                                  className="field !w-32 !py-2 text-right"
                                  value={limitInputs[c] ?? ''}
                                  onChange={(e) => setLimitInputs((p) => ({ ...p, [c]: e.target.value }))}
                                />
                              </label>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                            <button className="btn-primary" type="submit">
                              Save limits
                            </button>
                            <span className="muted text-sm">
                              Limits add up to <strong className="number">{rupees(limitsTotalPaise)}</strong>
                              {preferences.monthlyBudgetPaise > 0 &&
                                limitsTotalPaise > preferences.monthlyBudgetPaise &&
                                ', more than your overall budget'}
                            </span>
                            {limitMessage && (
                              <span role="status" className="text-sm text-teal-700 dark:text-teal-400">
                                {limitMessage}
                              </span>
                            )}
                          </div>
                        </form>
                      </section>
                    </div>
                  )}
                  {page === 'settings' && (
                    <div className="grid lg:grid-cols-2 gap-4">
                      <section className="panel p-6">
                        <h3 className="section-title">Appearance & accounting</h3>
                        <p className="muted text-sm mt-1 mb-5">Customize how your money is displayed.</p>
                        <label className="block text-sm font-semibold mb-4">
                          Theme
                          <select
                            className="field mt-2"
                            value={preferences.theme}
                            onChange={(e) => setPref({ theme: e.target.value as 'light' | 'dark' })}
                          >
                            <option value="light">Light</option>
                            <option value="dark">Dark</option>
                          </select>
                        </label>
                        <label className="block text-sm font-semibold">
                          Refund accounting
                          <select
                            className="field mt-2"
                            value={view}
                            onChange={(e) => setPref({ accountingView: e.target.value as AccountingView })}
                          >
                            <option value="cash">Cash-date — refund when received</option>
                            <option value="adjusted">Adjusted — linked refund at expense date</option>
                          </select>
                        </label>
                        <p className="muted text-xs mt-3">
                          Standalone refunds always use their own date. Adjusted mode attributes linked
                          refunds to the original expense date.
                        </p>
                      </section>
                      <section className="panel p-6">
                        <h3 className="section-title">Your data stays yours</h3>
                        <p className="muted text-sm mt-2 leading-relaxed">
                          All records live in this browser's IndexedDB. No account, external database, or
                          internet connection is needed after the app is installed and its assets are cached
                          by the browser (offline caching is not guaranteed).
                        </p>
                        <div className="mt-5 space-y-2 text-sm">
                          <p>
                            <strong>{transactions.length}</strong> total transactions
                          </p>
                          <p>
                            Export your complete JSON backup from the Transactions screen, then store it in a
                            safe place.
                          </p>
                          <p>
                            CSV exports include the currently filtered transactions. JSON restore replaces all
                            existing local records after confirmation.
                          </p>
                        </div>
                        <div className="mt-5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm">
                          Clearing site data, using private browsing, or changing devices can remove your
                          records. Keep external backups.
                        </div>
                        <button className="btn-outline mt-4" onClick={() => setPage('transactions')}>
                          <Download size={16} /> Go to backup controls
                        </button>
                      </section>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#101012]/95 backdrop-blur border-t border-zinc-200 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 max-w-md mx-auto h-16">
          {mobileTabs.map((tab) =>
            tab === 'add' ? (
              <div key="add" className="grid place-items-center">
                <button
                  onClick={openNew}
                  aria-label="Add transaction"
                  className="-mt-6 w-14 h-14 rounded-full bg-teal-700 hover:bg-teal-800 text-white grid place-items-center shadow-lg shadow-teal-900/30 ring-4 ring-white dark:ring-[#101012]"
                >
                  <Plus size={26} />
                </button>
              </div>
            ) : (
              <button
                key={tab}
                onClick={() => {
                  setPage(tab);
                  window.scrollTo({ top: 0 });
                }}
                aria-current={page === tab ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold capitalize ${page === tab ? 'text-teal-700 dark:text-teal-400' : 'muted'}`}
              >
                {(() => {
                  const Icon = pages.find(([p]) => p === tab)![1];
                  return <Icon size={21} strokeWidth={page === tab ? 2.4 : 2} />;
                })()}
                {tab === 'transactions' ? 'Activity' : tab}
              </button>
            ),
          )}
        </div>
      </nav>
      <TransactionModal
        open={modal}
        editing={editing}
        transactions={transactions}
        onClose={() => setModal(false)}
        onSave={upsert}
      />
    </div>
  );
}
