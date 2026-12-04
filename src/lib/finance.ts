import type { AccountingView, MonthlySummary, Transaction } from '../types/finance';
export const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
export const toPaise = (input: string | number) => {
  const n = Number(input);
  if (!Number.isFinite(n) || n <= 0) throw new Error('Enter a positive amount');
  return Math.round(n * 100);
};
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthOf = (date: string) => date.slice(0, 7);
export const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
};
export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
export const inRange = (date: string, start: string, end: string) => date >= start && date <= end;
export const attributedDate = (t: Transaction, all: Transaction[], view: AccountingView) =>
  view === 'adjusted' && t.type === 'refund' && t.linkedExpenseId
    ? (all.find((e) => e.id === t.linkedExpenseId && e.type === 'expense')?.date ?? t.date)
    : t.date;
export const scopedTransactions = (
  all: Transaction[],
  start: string,
  end: string,
  view: AccountingView,
  context: 'all' | 'personal' | 'business' = 'all',
) =>
  all.filter(
    (t) => inRange(attributedDate(t, all, view), start, end) && (context === 'all' || t.context === context),
  );
export const summarize = (ts: Transaction[]): MonthlySummary => {
  const grossOutflow = ts.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amountPaise, 0);
  const refundCredits = ts.filter((t) => t.type === 'refund').reduce((s, t) => s + t.amountPaise, 0);
  const totalInflow = ts.filter((t) => t.type === 'income').reduce((s, t) => s + t.amountPaise, 0);
  const netSpend = grossOutflow - refundCredits;
  const netCashflow = totalInflow - netSpend;
  return {
    grossOutflow,
    refundCredits,
    totalInflow,
    netSpend,
    netCashflow,
    savingsRate: totalInflow > 0 ? (netCashflow / totalInflow) * 100 : null,
    expenseCount: ts.filter((t) => t.type === 'expense').length,
  };
};
export const pctDelta = (current: number, prior: number) =>
  prior === 0 ? null : ((current - prior) / Math.abs(prior)) * 100;
export const categories = (ts: Transaction[]) =>
  Object.entries(
    ts
      .filter((t) => t.type === 'expense')
      .reduce<Record<string, number>>((a, t) => {
        a[t.category] = (a[t.category] ?? 0) + t.amountPaise;
        return a;
      }, {}),
  )
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
export const dailySeries = (
  ts: Transaction[],
  all: Transaction[],
  start: string,
  end: string,
  view: AccountingView,
  budgetPaise: number,
  asOf: string = today(),
) => {
  const result: { date: string; label: string; spend: number | null; budget: number }[] = [];
  let total = 0;
  const days =
    Math.round((new Date(`${end}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime()) / 86400000) +
    1;
  for (let i = 0; i < days; i++) {
    const d = new Date(`${start}T12:00:00`);
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    total += ts
      .filter((t) => attributedDate(t, all, view) === key)
      .reduce(
        (s, t) => s + (t.type === 'expense' ? t.amountPaise : t.type === 'refund' ? -t.amountPaise : 0),
        0,
      );
    result.push({
      date: key,
      label: `${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })}`,
      // Future days have no data yet; leave a gap instead of a flat line.
      spend: key > asOf ? null : total / 100,
      budget: ((budgetPaise / 100) * (i + 1)) / days,
    });
  }
  return result;
};
export const isValidDate = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(`${s}T12:00:00`)) &&
  new Date(`${s}T12:00:00`).toISOString().slice(0, 10) === s;

/** Formats a Date as a local YYYY-MM-DD string. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};

/** Inclusive number of days from start to end. */
export const daysBetween = (start: string, end: string) =>
  Math.round((new Date(`${end}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime()) / 86400000) +
  1;

/** Adds months to a date, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export const addMonths = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(y, m - 1 + n, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, last));
  return isoDate(target);
};

/**
 * ID generator that also works outside secure contexts (e.g. the dev server opened on a phone over
 * http://192.168.x.x), where crypto.randomUUID is unavailable.
 */
export const newId = (): string => {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch {
      /* fall through */
    }
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/** Days of [from, to] that have already happened as of `asOf` (0 for a future period). */
export const elapsedDays = (from: string, to: string, asOf: string) => {
  const days = daysBetween(from, to);
  if (to < asOf) return days;
  if (from > asOf) return 0;
  return Math.min(days, daysBetween(from, asOf));
};

/**
 * The comparison window for "vs previous period". For a period still in progress, the prior window is
 * cut to the same number of elapsed days so a half-finished month is compared like-for-like.
 */
export const priorWindow = (from: string, to: string, asOf: string, monthMode: boolean) => {
  const days = daysBetween(from, to);
  let start: string;
  let fullEnd: string;
  if (monthMode) {
    const m = previousMonth(monthOf(from));
    start = `${m}-01`;
    fullEnd = `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
  } else {
    fullEnd = addDays(from, -1);
    start = addDays(from, -days);
  }
  const elapsed = elapsedDays(from, to, asOf);
  if (elapsed > 0 && elapsed < days) {
    const cut = addDays(start, elapsed - 1);
    return { start, end: cut < fullEnd ? cut : fullEnd, partial: true };
  }
  return { start, end: fullEnd, partial: false };
};

/** Sum of refunds linked to an expense, optionally ignoring one refund (the one being edited). */
export const linkedRefundTotal = (all: Transaction[], expenseId: string, excludeId?: string) =>
  all
    .filter((t) => t.type === 'refund' && t.linkedExpenseId === expenseId && t.id !== excludeId)
    .reduce((s, t) => s + t.amountPaise, 0);

/**
 * Validates an edit to an existing expense against refunds linked to it. Returns an error message, or
 * null if the edit is safe.
 */
export const linkedExpenseEditError = (
  all: Transaction[],
  original: Transaction | null,
  next: { type: Transaction['type']; amountPaise: number },
) => {
  if (!original || original.type !== 'expense') return null;
  const linked = linkedRefundTotal(all, original.id);
  if (linked === 0) return null;
  if (next.type !== 'expense')
    return 'This expense has linked refunds, so its type cannot be changed. Remove or unlink those refunds first.';
  if (next.amountPaise < linked)
    return `Linked refunds total ${rupees(linked)}, so the expense cannot be less than that.`;
  return null;
};

/**
 * Net spend per expense category. Refunds linked to an expense are subtracted from that expense's
 * category; standalone refunds are not tied to a category and are left out here.
 */
export const categorySpend = (ts: Transaction[], all: Transaction[]) => {
  const totals: Record<string, number> = {};
  for (const t of ts) {
    if (t.type === 'expense') totals[t.category] = (totals[t.category] ?? 0) + t.amountPaise;
    else if (t.type === 'refund' && t.linkedExpenseId) {
      const parent = all.find((e) => e.id === t.linkedExpenseId && e.type === 'expense');
      if (parent) totals[parent.category] = (totals[parent.category] ?? 0) - t.amountPaise;
    }
  }
  return totals;
};

export type PaceStatus = 'none' | 'on-track' | 'over-pace' | 'over-budget';
/** Compares spend with a limit, and with where an even pace would be after `elapsed` of `days`. */
export const paceStatus = (spent: number, limit: number, elapsed: number, days: number): PaceStatus => {
  if (limit <= 0) return 'none';
  if (spent > limit) return 'over-budget';
  if (elapsed > 0 && elapsed < days && spent > (limit * elapsed) / days) return 'over-pace';
  return 'on-track';
};
