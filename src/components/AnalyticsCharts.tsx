import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
} from 'recharts';
import type { Transaction, AccountingView } from '../types/finance';
import { attributedDate, categories, dailySeries, rupees } from '../lib/finance';
export default function AnalyticsCharts({
  transactions,
  all,
  start,
  end,
  view,
  budget,
  showCategories = true,
}: {
  transactions: Transaction[];
  all: Transaction[];
  start: string;
  end: string;
  view: AccountingView;
  budget: number;
  /** Overview shows categories in its own card, so it hides this panel. */
  showCategories?: boolean;
}) {
  const series = dailySeries(transactions, all, start, end, view, budget);
  const ranked = categories(transactions)
    .slice(0, 7)
    .map((x) => ({ ...x, amount: x.value / 100 }));
  return (
    <div className={`grid gap-4 ${showCategories ? 'xl:grid-cols-[1.5fr_1fr]' : ''}`}>
      <section className="panel p-5">
        <div className="mb-5">
          <h2 className="section-title">Spending trajectory</h2>
          <p className="muted text-sm">Cumulative net spending against budget pacing</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <defs>
                <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#0d9488" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#a1a1aa" opacity={0.2} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10 }}
                minTickGap={28}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10 }}
                tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <Tooltip
                formatter={(v: number, name: string) => [
                  rupees(v * 100),
                  name === 'spend' ? 'Net spend' : 'Budget pace',
                ]}
              />
              <Area
                type="monotone"
                dataKey="spend"
                name="spend"
                stroke="#0d9488"
                strokeWidth={2.5}
                fill="url(#spendGradient)"
              />
              <Area
                type="monotone"
                dataKey="budget"
                name="budget"
                stroke="#a1a1aa"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      {showCategories && (
        <section className="panel p-5">
          <h2 className="section-title">Spending by category</h2>
          <p className="muted text-sm mb-5">Ranked gross expense categories</p>
          {ranked.length === 0 ? (
            <div className="h-64 grid place-items-center muted text-sm">
              Add expenses to see your category mix.
            </div>
          ) : (
            <div className="space-y-4">
              {ranked.map((c, i) => (
                <div key={c.name}>
                  <div className="flex justify-between gap-2 text-sm mb-1.5">
                    <span className="truncate">{c.name}</span>
                    <span className="number font-semibold shrink-0">{rupees(c.value)}</span>
                  </div>
                  <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(c.value / ranked[0].value) * 100}%`,
                        background: [
                          '#0f766e',
                          '#0d9488',
                          '#14b8a6',
                          '#5eead4',
                          '#94a3b8',
                          '#a1a1aa',
                          '#d4d4d8',
                        ][i],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
/**
 * Monthly income vs net spend. `transactions` should already be filtered to the selected context;
 * `all` is the full list, used to find a linked refund's original expense in adjusted view.
 */
export function ComparisonChart({
  transactions,
  all,
  view,
}: {
  transactions: Transaction[];
  all: Transaction[];
  view: AccountingView;
}) {
  const groups = Object.entries(
    transactions.reduce<Record<string, { income: number; expense: number; refund: number }>>((a, t) => {
      const key = attributedDate(t, all, view).slice(0, 7);
      a[key] ??= { income: 0, expense: 0, refund: 0 };
      a[key][t.type] += t.amountPaise / 100;
      return a;
    }, {}),
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, v]) => ({ month, income: v.income, spend: v.expense - v.refund }));
  return (
    <section className="panel p-5">
      <h2 className="section-title">Income vs net spending</h2>
      <p className="muted text-sm mb-5">
        Last 12 months with activity · {view === 'adjusted' ? 'adjusted view' : 'cash-date view'}
      </p>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={groups}>
            <CartesianGrid vertical={false} stroke="#a1a1aa" opacity={0.2} />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v: number) => rupees(v * 100)} />
            <ReferenceLine y={0} stroke="#a1a1aa" />
            <Bar dataKey="income" fill="#0d9488" radius={[5, 5, 0, 0]} name="Income" />
            <Bar dataKey="spend" fill="#94a3b8" radius={[5, 5, 0, 0]} name="Net spend" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
