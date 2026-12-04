import { CalendarClock } from 'lucide-react';
import type { Transaction } from '../../types/finance';
import { daysBetween, rupees, today } from '../../lib/finance';

interface Props {
  /** Recurring expenses, soonest due first. */
  bills: Transaction[];
  onMarkPaid: (t: Transaction) => void;
  onViewAll: () => void;
}

const dueText = (due: string) => {
  const now = today();
  if (due < now) {
    const late = daysBetween(due, now) - 1;
    return { text: `${late} day${late === 1 ? '' : 's'} overdue`, overdue: true };
  }
  if (due === now) return { text: 'Due today', overdue: false };
  const until = daysBetween(now, due) - 1;
  return { text: until === 1 ? 'Due tomorrow' : `Due in ${until} days`, overdue: false };
};

/** The next few recurring payments, with overdue ones flagged. */
export default function UpcomingBills({ bills, onMarkPaid, onViewAll }: Props) {
  const shown = bills.slice(0, 4);
  const total = bills.reduce((s, t) => s + t.amountPaise, 0);
  return (
    <section className="panel p-5">
      <div className="flex justify-between items-start gap-3 mb-4">
        <div>
          <h3 className="section-title flex items-center gap-2">
            <CalendarClock size={18} className="text-teal-700" /> Coming up
          </h3>
          <p className="muted text-sm">
            {bills.length ? `${bills.length} recurring · ${rupees(total)}` : 'Recurring payments'}
          </p>
        </div>
        {bills.length > shown.length && (
          <button className="text-sm font-semibold text-teal-700 dark:text-teal-400" onClick={onViewAll}>
            View all
          </button>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="muted text-sm">
          Nothing scheduled. Tick “Mark as recurring” on an expense like rent or a subscription to see it
          here.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {shown.map((t) => {
            const due = dueText(t.nextDueDate ?? today());
            return (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{t.description}</p>
                  <p
                    className={`text-xs ${due.overdue ? 'text-red-600 font-semibold' : 'muted'}`}
                    title={t.nextDueDate}
                  >
                    {due.text}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="number text-sm font-bold">{rupees(t.amountPaise)}</span>
                  <button className="btn-outline !px-2.5 !py-1.5 !text-xs" onClick={() => onMarkPaid(t)}>
                    Paid
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
