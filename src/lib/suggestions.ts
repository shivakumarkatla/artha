import type { PaymentMode, Transaction, TransactionType } from '../types/finance';
import { addDays, today } from './finance';

export interface QuickFill {
  description: string;
  amountPaise: number;
  category: string;
  paymentMode: PaymentMode;
}

const DEFAULT_FILLS: QuickFill[] = [
  { description: 'Chai / Coffee', amountPaise: 3000, category: 'Food & Dining', paymentMode: 'UPI' },
  { description: 'Transit', amountPaise: 5000, category: 'Transit & Commute', paymentMode: 'UPI' },
  { description: 'Groceries', amountPaise: 30000, category: 'Groceries', paymentMode: 'UPI' },
  {
    description: 'Subscription',
    amountPaise: 49900,
    category: 'SaaS & Digital Tools',
    paymentMode: 'Credit Card',
  },
];

const key = (s: string) => s.trim().toLowerCase();
const newestFirst = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * One-tap entries learned from what you record most often in the last 90 days (at least twice), using
 * the latest amount. Expenses are topped up with a few generic defaults until you have history.
 */
export const quickFills = (
  all: Transaction[],
  type: TransactionType,
  limit = 4,
  asOf = today(),
): QuickFill[] => {
  if (type === 'refund') return [];
  const since = addDays(asOf, -90);
  const groups = new Map<string, { count: number; latest: Transaction }>();
  for (const t of all) {
    if (t.type !== type || t.date < since || !t.description.trim()) continue;
    const k = `${key(t.description)}|${t.category}`;
    const g = groups.get(k);
    if (!g) groups.set(k, { count: 1, latest: t });
    else {
      g.count++;
      if (newestFirst(t, g.latest) < 0) g.latest = t;
    }
  }
  const learned = [...groups.values()]
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.count - a.count || newestFirst(a.latest, b.latest))
    .slice(0, limit)
    .map(({ latest: t }) => ({
      description: t.description,
      amountPaise: t.amountPaise,
      category: t.category,
      paymentMode: t.paymentMode,
    }));
  if (type !== 'expense') return learned;
  const taken = new Set(learned.map((f) => key(f.description)));
  return [...learned, ...DEFAULT_FILLS.filter((f) => !taken.has(key(f.description)))].slice(0, limit);
};

/** Orders options by how often they were used (most first); unused ones keep their original order. */
export const rankByUse = <T extends string>(options: readonly T[], used: string[]): T[] => {
  const counts = new Map<string, number>();
  for (const u of used) counts.set(u, (counts.get(u) ?? 0) + 1);
  return options
    .map((o, i) => ({ o, i, n: counts.get(o) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.o);
};

/** The payment method of the most recently created entry, so the form starts on what you normally use. */
export const lastPaymentMode = (all: Transaction[]): PaymentMode | null =>
  all.reduce<Transaction | null>((best, t) => (!best || t.createdAt > best.createdAt ? t : best), null)
    ?.paymentMode ?? null;

/** The latest earlier entry with the same description and type, used to pre-fill its details. */
export const previousMatch = (all: Transaction[], type: TransactionType, description: string) => {
  const k = key(description);
  if (!k) return null;
  return all.filter((t) => t.type === type && key(t.description) === k).sort(newestFirst)[0] ?? null;
};

/** Distinct past descriptions for a type, most recent first, for typing suggestions. */
export const pastDescriptions = (all: Transaction[], type: TransactionType, limit = 30) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of all.filter((x) => x.type === type).sort(newestFirst)) {
    const k = key(t.description);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t.description);
    if (out.length >= limit) break;
  }
  return out;
};
