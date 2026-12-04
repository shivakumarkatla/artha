import { ArrowDownLeft, ArrowUpRight, RotateCcw } from 'lucide-react';
import type { Transaction } from '../../types/finance';
import { rupees } from '../../lib/finance';

interface Props {
  transactions: Transaction[];
  onEdit: (t: Transaction) => void;
  onViewAll: () => void;
  onAdd: () => void;
}

const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** A compact, tappable list of the latest entries. Full filters and exports live on Transactions. */
export default function RecentActivity({ transactions, onEdit, onViewAll, onAdd }: Props) {
  const recent = transactions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);
  return (
    <section className="panel p-5">
      <div className="flex justify-between items-center gap-3 mb-3">
        <h3 className="section-title">Recent activity</h3>
        <button className="text-sm font-semibold text-teal-700 dark:text-teal-400" onClick={onViewAll}>
          All transactions →
        </button>
      </div>
      {recent.length === 0 ? (
        <div className="py-8 text-center">
          <p className="muted text-sm">Nothing recorded in this period.</p>
          <button className="btn-outline mt-3" onClick={onAdd}>
            Add a transaction
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {recent.map((t) => {
            const Icon =
              t.type === 'expense' ? ArrowUpRight : t.type === 'income' ? ArrowDownLeft : RotateCcw;
            const credit = t.type !== 'expense';
            return (
              <li key={t.id}>
                <button
                  className="w-full flex items-center gap-3 py-3 text-left rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 -mx-2 px-2"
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
                      {t.category} · {dateLabel(t.date)} · {t.paymentMode}
                    </span>
                  </span>
                  <span
                    className={`number text-sm font-bold shrink-0 ${credit ? 'text-teal-700 dark:text-teal-400' : ''}`}
                  >
                    {credit ? '+' : '−'}
                    {rupees(t.amountPaise)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
