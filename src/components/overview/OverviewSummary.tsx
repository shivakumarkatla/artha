import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react';
import type { MonthlySummary } from '../../types/finance';
import { paceStatus, pctDelta, rupees } from '../../lib/finance';

interface Props {
  periodLabel: string;
  summary: MonthlySummary;
  previous: MonthlySummary;
  partialComparison: boolean;
  budgetPaise: number;
  elapsed: number;
  days: number;
  forecast: number | null;
  onSetBudget: () => void;
}

const statusStyle = {
  'on-track': ['On track', 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300'],
  'over-pace': ['Spending fast', 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'],
  'over-budget': ['Over budget', 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'],
  none: ['No budget set', 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'],
} as const;

/** The top of Overview: what came in, what went out, what is left, and how the budget is pacing. */
export default function OverviewSummary({
  periodLabel,
  summary,
  previous,
  partialComparison,
  budgetPaise,
  elapsed,
  days,
  forecast,
  onSetBudget,
}: Props) {
  const status = paceStatus(summary.netSpend, budgetPaise, elapsed, days);
  const [statusText, statusClass] = statusStyle[status];
  const used = budgetPaise > 0 ? Math.max(0, (summary.netSpend / budgetPaise) * 100) : 0;
  const pacePct = days > 0 ? (elapsed / days) * 100 : 0;
  const left = budgetPaise - summary.netSpend;
  const delta = pctDelta(summary.netSpend, previous.netSpend);
  const inProgress = elapsed > 0 && elapsed < days;
  const positive = summary.netCashflow >= 0;

  return (
    <section className="panel p-5 md:p-7" aria-labelledby="overview-period">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">{inProgress ? `Day ${elapsed} of ${days}` : 'Period summary'}</p>
          <h3 id="overview-period" className="text-xl font-extrabold tracking-tight mt-1">
            {periodLabel}
          </h3>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass}`}>{statusText}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">
        <div className="rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-teal-800 dark:text-teal-300">
            <ArrowDownLeft size={16} /> Money in
          </p>
          <p className="number text-lg sm:text-2xl md:text-3xl font-bold mt-2 break-words">
            {rupees(summary.totalInflow)}
          </p>
          <p className="muted text-xs mt-1">Income received</p>
        </div>
        <div className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            <ArrowUpRight size={16} /> Money out
          </p>
          <p className="number text-lg sm:text-2xl md:text-3xl font-bold mt-2 break-words">
            {rupees(summary.netSpend)}
          </p>
          <p className="muted text-xs mt-1">
            {summary.refundCredits > 0
              ? `${rupees(summary.grossOutflow)} spent − ${rupees(summary.refundCredits)} refunded`
              : `${summary.expenseCount} expense${summary.expenseCount === 1 ? '' : 's'}`}
          </p>
        </div>
        <div
          className={`col-span-2 sm:col-span-1 rounded-2xl p-4 ${positive ? 'bg-zinc-900 text-white dark:bg-teal-900/60' : 'bg-red-50 dark:bg-red-950/50'}`}
        >
          <p
            className={`flex items-center gap-1.5 text-sm font-semibold ${positive ? 'text-zinc-300' : 'text-red-700 dark:text-red-300'}`}
          >
            <PiggyBank size={16} /> Left over
          </p>
          <p
            className={`number text-lg sm:text-2xl md:text-3xl font-bold mt-2 break-words ${positive ? 'text-emerald-300' : 'text-red-700 dark:text-red-300'}`}
          >
            {rupees(summary.netCashflow)}
          </p>
          <p className={`text-xs mt-1 ${positive ? 'text-zinc-300' : 'muted'}`}>
            {summary.savingsRate === null
              ? 'Add income to see what you keep'
              : summary.savingsRate >= 0
                ? `You kept ${summary.savingsRate.toFixed(0)}% of your income`
                : 'You spent more than you earned'}
          </p>
        </div>
      </div>

      <div className="mt-6">
        {budgetPaise > 0 ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <p>
                <span className="number font-bold">{rupees(summary.netSpend)}</span>
                <span className="muted"> of {rupees(budgetPaise)} budget</span>
              </p>
              <p
                className={`number font-semibold ${left < 0 ? 'text-red-600' : 'text-teal-700 dark:text-teal-400'}`}
              >
                {left < 0 ? `${rupees(-left)} over` : `${rupees(left)} left`}
              </p>
            </div>
            <div
              className="relative h-3 bg-zinc-100 dark:bg-zinc-800 rounded-full mt-2"
              role="progressbar"
              aria-label="Budget used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(100, used))}
            >
              <div
                className={`h-full rounded-full ${status === 'over-budget' ? 'bg-red-500' : status === 'over-pace' ? 'bg-amber-500' : 'bg-teal-600'}`}
                style={{ width: `${Math.min(100, used)}%` }}
              />
              {inProgress && (
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-zinc-900 dark:bg-zinc-100 rounded"
                  style={{ left: `${pacePct}%` }}
                  title="Even-pace marker"
                />
              )}
            </div>
            <div className="flex flex-wrap justify-between gap-2 mt-2 text-xs muted">
              <span>
                {inProgress
                  ? `The line marks an even pace for day ${elapsed}`
                  : `${used.toFixed(0)}% of budget used`}
              </span>
              {inProgress && forecast !== null && <span>On pace to spend {rupees(forecast)}</span>}
            </div>
          </>
        ) : (
          <button className="btn-outline" onClick={onSetBudget}>
            Set a monthly budget to track your pace
          </button>
        )}
        {delta !== null && (
          <p className="text-sm mt-4">
            Spending is{' '}
            <strong className={delta > 0 ? 'text-red-600' : 'text-teal-700 dark:text-teal-400'}>
              {Math.abs(delta).toFixed(0)}% {delta > 0 ? 'higher' : 'lower'}
            </strong>{' '}
            than {partialComparison ? 'the same point last period' : 'the previous period'} (
            {rupees(previous.netSpend)}).
          </p>
        )}
      </div>
    </section>
  );
}
