import { rupees } from '../../lib/finance';

interface Props {
  /** Net spend per category for the period, in paise. */
  spend: Record<string, number>;
  /** Monthly limit per category, in paise. */
  limits: Record<string, number>;
  onManage: () => void;
}

const barColor = {
  'over-budget': 'bg-red-500',
  'near-limit': 'bg-amber-500',
  'on-track': 'bg-teal-600',
  none: 'bg-zinc-400 dark:bg-zinc-500',
} as const;

/**
 * Categories are judged against their limit only, not an even daily pace: bills like rent land all at
 * once, so pace warnings here would mostly be noise. The overall budget in the summary does track pace.
 */
type CategoryStatus = 'none' | 'over-budget' | 'near-limit' | 'on-track';
const categoryStatus = (spent: number, limit: number): CategoryStatus =>
  limit <= 0 ? 'none' : spent > limit ? 'over-budget' : spent >= limit * 0.9 ? 'near-limit' : 'on-track';

/** "Where your money went": each category's spend, against its limit when one is set. */
export default function CategoryBreakdown({ spend, limits, onManage }: Props) {
  const names = Array.from(
    new Set([...Object.keys(spend), ...Object.keys(limits).filter((k) => limits[k] > 0)]),
  );
  const rows = names
    .map((name) => {
      const spent = spend[name] ?? 0;
      const limit = limits[name] ?? 0;
      return { name, spent, limit, status: categoryStatus(spent, limit) };
    })
    .filter((r) => r.spent !== 0 || r.limit > 0)
    // Problems first, then the biggest spends.
    .sort((a, b) => {
      const rank = { 'over-budget': 0, 'near-limit': 1, 'on-track': 2, none: 3 };
      return rank[a.status] - rank[b.status] || b.spent - a.spent;
    });
  const maxUnlimited = Math.max(1, ...rows.filter((r) => r.limit === 0).map((r) => r.spent));
  const hasLimits = rows.some((r) => r.limit > 0);

  return (
    <section className="panel p-5">
      <div className="flex justify-between items-start gap-3 mb-5">
        <div>
          <h3 className="section-title">Where your money went</h3>
          <p className="muted text-sm">
            {hasLimits ? 'Spending by category against your limits' : 'Spending by category this period'}
          </p>
        </div>
        <button
          className="text-sm font-semibold text-teal-700 dark:text-teal-400 shrink-0"
          onClick={onManage}
        >
          {hasLimits ? 'Edit limits' : 'Set limits'}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="muted text-sm py-8 text-center">Add expenses to see where your money goes.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const width =
              r.limit > 0
                ? Math.min(100, Math.max(0, (r.spent / r.limit) * 100))
                : Math.max(0, (r.spent / maxUnlimited) * 100);
            return (
              <li key={r.name}>
                <div className="flex justify-between gap-2 text-sm mb-1.5">
                  <span className="truncate font-medium">{r.name}</span>
                  <span className="number shrink-0">
                    <strong>{rupees(r.spent)}</strong>
                    {r.limit > 0 && <span className="muted"> / {rupees(r.limit)}</span>}
                  </span>
                </div>
                <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor[r.status]}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
                {r.status === 'over-budget' && (
                  <p className="text-xs text-red-600 mt-1">{rupees(r.spent - r.limit)} over limit</p>
                )}
                {r.status === 'near-limit' && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                    {r.spent >= r.limit ? 'Limit reached' : `${rupees(r.limit - r.spent)} left`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
