import { Fragment, useMemo, useState } from 'react';
import {
  Download,
  Upload,
  Search,
  SlidersHorizontal,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import type { Transaction, FilterState, Backup, Preferences } from '../types/finance';
import { PAYMENT_MODES } from '../types/finance';
import { addDays, rupees, today } from '../lib/finance';
import { validateBackup } from '../lib/db';
const csvEscape = (v: unknown) =>
  `"${String(v ?? '')
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replaceAll('"', '""')}"`;
function download(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
interface Props {
  transactions: Transaction[];
  all: Transaction[];
  preferences: Preferences;
  onEdit: (t: Transaction) => void;
  onDelete: (id: string) => Promise<unknown>;
  onRestore: (b: Backup) => Promise<unknown>;
}
const dayLabel = (date: string) => {
  const t = today();
  if (date === t) return 'Today';
  if (date === addDays(t, -1)) return 'Yesterday';
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
};

export default function TransactionLedger({
  transactions,
  all,
  preferences,
  onEdit,
  onDelete,
  onRestore,
}: Props) {
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    type: 'all',
    category: '',
    paymentMode: '',
    context: 'all',
    sort: 'newest',
  });
  const [message, setMessage] = useState('');
  const [importing, setImporting] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const update = (key: keyof FilterState, value: string) => setFilters((p) => ({ ...p, [key]: value }));
  const visible = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            (filters.type === 'all' || t.type === filters.type) &&
            (filters.context === 'all' || t.context === filters.context) &&
            (!filters.category || t.category === filters.category) &&
            (!filters.paymentMode || t.paymentMode === filters.paymentMode) &&
            `${t.description} ${t.note} ${t.merchant} ${t.project} ${t.reference}`
              .toLowerCase()
              .includes(filters.search.toLowerCase()),
        )
        .sort((a, b) =>
          filters.sort === 'largest'
            ? b.amountPaise - a.amountPaise
            : filters.sort === 'oldest'
              ? a.date.localeCompare(b.date)
              : b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
        ),
    [transactions, filters],
  );
  const activeFilters = [
    filters.context !== 'all',
    filters.paymentMode !== '',
    filters.category !== '',
    filters.sort !== 'newest',
  ].filter(Boolean).length;
  // Group by day for date sorts; "largest first" stays a flat list.
  const groups = useMemo(() => {
    if (filters.sort === 'largest') return [{ date: '', items: visible, net: 0 }];
    const out: { date: string; items: Transaction[]; net: number }[] = [];
    for (const t of visible) {
      const last = out[out.length - 1];
      const signed = t.type === 'expense' ? -t.amountPaise : t.amountPaise;
      if (last && last.date === t.date) {
        last.items.push(t);
        last.net += signed;
      } else out.push({ date: t.date, items: [t], net: signed });
    }
    return out;
  }, [visible, filters.sort]);
  const exportJson = () =>
    download(
      `artha-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        { app: 'artha', version: 1, exportedAt: new Date().toISOString(), transactions: all, preferences },
        null,
        2,
      ),
      'application/json',
    );
  const exportCsv = () => {
    const keys = [
      'date',
      'type',
      'description',
      'category',
      'context',
      'amountINR',
      'paymentMode',
      'merchant',
      'project',
      'reference',
      'note',
      'recurring',
      'nextDueDate',
      'linkedExpenseId',
    ];
    const lines = [
      keys.map(csvEscape).join(','),
      ...visible.map((t) =>
        keys
          .map((k) =>
            csvEscape(
              k === 'amountINR' ? (t.amountPaise / 100).toFixed(2) : (t[k as keyof Transaction] ?? ''),
            ),
          )
          .join(','),
      ),
    ];
    download('artha-transactions.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };
  const importJson = async (file: File) => {
    setImporting(true);
    setMessage('');
    try {
      if (file.size > 20_000_000) throw new Error('Backup exceeds 20 MB');
      const parsed = validateBackup(JSON.parse(await file.text()));
      if (
        !window.confirm(
          `Replace ALL local data with ${parsed.transactions.length} backup transactions? This cannot be undone. Export your current backup first.`,
        )
      )
        return;
      await onRestore(parsed);
      setMessage('Backup restored successfully');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setImporting(false);
    }
  };
  const remove = async (t: Transaction) => {
    if (!window.confirm(`Delete “${t.description}” (${rupees(t.amountPaise)})?`)) return;
    try {
      await onDelete(t.id);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  return (
    <section className="panel p-4 md:p-6">
      <div className="flex flex-wrap gap-3 justify-between items-start mb-5">
        <div>
          <h2 className="section-title">Transaction ledger</h2>
          <p className="muted text-sm">{visible.length} matching entries · All details in one place</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline !px-3" onClick={exportCsv}>
            <Download size={15} /> CSV
          </button>
          <button className="btn-outline !px-3" onClick={exportJson}>
            <Download size={15} /> Backup
          </button>
          <label className="btn-outline !px-3 cursor-pointer">
            <Upload size={15} /> {importing ? 'Importing…' : 'Restore'}
            <input
              disabled={importing}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importJson(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
      <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
        {(['all', 'expense', 'income', 'refund'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={filters.type === t}
            onClick={() => update('type', t)}
            className={`shrink-0 px-3 py-2 text-xs font-semibold rounded-lg capitalize ${filters.type === t ? 'bg-teal-700 text-white' : 'bg-zinc-100 dark:bg-zinc-800'}`}
          >
            {t === 'all'
              ? 'All transactions'
              : t === 'expense'
                ? 'Expenses'
                : t === 'refund'
                  ? 'Refunds'
                  : 'Income'}
          </button>
        ))}
      </div>
      <div className="flex gap-2 mb-2 md:hidden">
        <label className="relative flex-1">
          <Search size={16} className="absolute left-3 top-3.5 text-zinc-400" />
          <input
            aria-label="Search transactions"
            className="field !pl-9"
            placeholder="Search…"
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
          />
        </label>
        <button
          className={`btn-outline !px-3 ${activeFilters ? '!border-teal-600 !text-teal-700 dark:!text-teal-400' : ''}`}
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal size={16} />
          {activeFilters ? activeFilters : <span className="sr-only">Filters</span>}
        </button>
      </div>
      <div
        className={`${showFilters ? 'grid' : 'hidden'} md:grid grid-cols-2 lg:grid-cols-5 gap-2 mb-3 md:mb-5`}
      >
        <label className="relative lg:col-span-2 hidden md:block">
          <Search size={16} className="absolute left-3 top-3.5 text-zinc-400" />
          <input
            aria-label="Search transactions"
            className="field !pl-9"
            placeholder="Search description, merchant, notes…"
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
          />
        </label>
        <select
          aria-label="Filter context"
          className="field"
          value={filters.context}
          onChange={(e) => update('context', e.target.value)}
        >
          <option value="all">All contexts</option>
          <option value="personal">Personal</option>
          <option value="business">Business</option>
        </select>
        <select
          aria-label="Filter payment method"
          className="field"
          value={filters.paymentMode}
          onChange={(e) => update('paymentMode', e.target.value)}
        >
          <option value="">All payment modes</option>
          {PAYMENT_MODES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label="Sort transactions"
          className="field"
          value={filters.sort}
          onChange={(e) => update('sort', e.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="largest">Largest first</option>
        </select>
      </div>
      <div className={`${showFilters ? 'flex' : 'hidden'} md:flex gap-2 items-center mb-4`}>
        <span className="muted text-xs">Category:</span>
        <select
          aria-label="Filter category"
          className="field !w-auto max-w-full !py-1.5 !text-xs"
          value={filters.category}
          onChange={(e) => update('category', e.target.value)}
        >
          <option value="">All categories</option>
          {Array.from(new Set(transactions.map((t) => t.category)))
            .sort()
            .map((c) => (
              <option key={c}>{c}</option>
            ))}
        </select>
      </div>
      {message && (
        <p role="status" className="mb-4 text-sm text-teal-700 dark:text-teal-300">
          {message}
        </p>
      )}
      <ul className="md:hidden -mx-1">
        {groups.map(({ date, items, net }) => (
          <Fragment key={date || 'all'}>
            {date && (
              <li className="flex justify-between px-1 pt-4 pb-1 text-xs font-semibold muted">
                <span>{dayLabel(date)}</span>
                <span className="number">
                  {net > 0 ? '+' : net < 0 ? '−' : ''}
                  {rupees(Math.abs(net))}
                </span>
              </li>
            )}
            {items.map((t) => {
              const Icon =
                t.type === 'expense' ? ArrowUpRight : t.type === 'income' ? ArrowDownLeft : RotateCcw;
              const credit = t.type !== 'expense';
              return (
                <li key={t.id} className="flex items-center border-b border-zinc-100 dark:border-zinc-800/70">
                  <button
                    className="flex-1 min-w-0 flex items-center gap-3 py-3 px-1 text-left"
                    onClick={() => onEdit(t)}
                    aria-label={`Edit ${t.description}`}
                  >
                    <span
                      className={`p-2 rounded-lg shrink-0 ${t.type === 'expense' ? 'bg-zinc-100 dark:bg-zinc-800' : t.type === 'income' ? 'bg-teal-50 text-teal-700 dark:bg-teal-950' : 'bg-sky-50 text-sky-700 dark:bg-sky-950'}`}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold truncate">{t.description}</span>
                      <span className="block muted text-xs truncate">
                        {t.category} · {t.paymentMode}
                        {t.context === 'business' ? ' · Business' : ''}
                        {date ? '' : ` · ${dayLabel(t.date)}`}
                      </span>
                    </span>
                    <span
                      className={`number text-sm font-bold shrink-0 ${credit ? 'text-teal-700 dark:text-teal-400' : ''}`}
                    >
                      {credit ? '+' : '−'}
                      {rupees(t.amountPaise)}
                    </span>
                  </button>
                  <button
                    aria-label={`Delete ${t.description}`}
                    onClick={() => void remove(t)}
                    className="p-2.5 text-zinc-400 hover:text-red-600 rounded-lg shrink-0"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </Fragment>
        ))}
      </ul>
      <div className="overflow-x-auto hidden md:block">
        <table className="w-full text-sm min-w-[750px]">
          <thead>
            <tr className="text-left text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              {['Transaction', 'Date', 'Context / Payment', 'Category', 'Amount', 'Actions'].map((h) => (
                <th key={h} className="font-semibold py-3 pr-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((t) => {
              const Icon =
                t.type === 'expense' ? ArrowUpRight : t.type === 'income' ? ArrowDownLeft : RotateCcw;
              return (
                <tr
                  key={t.id}
                  className="border-b border-zinc-100 dark:border-zinc-800/70 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                >
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`p-2 rounded-lg ${t.type === 'expense' ? 'bg-zinc-100 dark:bg-zinc-800' : t.type === 'income' ? 'bg-teal-50 text-teal-700 dark:bg-teal-950' : 'bg-sky-50 text-sky-700 dark:bg-sky-950'}`}
                      >
                        <Icon size={16} />
                      </span>
                      <div>
                        <p className="font-semibold max-w-[240px] truncate" title={t.description}>
                          {t.description}
                        </p>
                        <p className="muted text-xs max-w-[240px] truncate" title={t.note}>
                          {t.merchant || t.project || t.note || t.type}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="pr-3 whitespace-nowrap number text-xs">{t.date}</td>
                  <td className="pr-3">
                    <span className="capitalize text-xs font-semibold">{t.context}</span>
                    <p className="muted text-xs">{t.paymentMode}</p>
                  </td>
                  <td className="pr-3 text-xs">{t.category}</td>
                  <td
                    className={`pr-3 whitespace-nowrap number font-bold ${t.type === 'income' || t.type === 'refund' ? 'text-teal-700 dark:text-teal-400' : ''}`}
                  >
                    {t.type === 'expense' ? '-' : '+'}
                    {rupees(t.amountPaise)}
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <button
                        title="Edit"
                        aria-label={`Edit ${t.description}`}
                        onClick={() => onEdit(t)}
                        className="p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        title="Delete"
                        aria-label={`Delete ${t.description}`}
                        onClick={() => void remove(t)}
                        className="p-2 hover:bg-red-50 text-red-600 dark:hover:bg-red-950 rounded-lg"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && (
        <div className="py-14 text-center">
          <p className="font-semibold">No matching transactions</p>
          <p className="muted text-sm mt-1">Try changing your filters or add a new transaction.</p>
        </div>
      )}
      <p className="muted text-xs mt-4">
        JSON backup includes all transactions and preferences. CSV exports the currently visible filtered
        ledger. Imports replace local data after confirmation.
      </p>
    </section>
  );
}
