import { describe, it, expect } from 'vitest';
import { summarize, scopedTransactions, pctDelta, toPaise } from '../src/lib/finance';
import type { Transaction } from '../src/types/finance';
const make = (
  id: string,
  type: Transaction['type'],
  amountPaise: number,
  date: string,
  linkedExpenseId?: string,
): Transaction => ({
  id,
  type,
  amountPaise,
  date,
  description: 'Test',
  category: 'Other Expense',
  context: 'personal',
  paymentMode: 'UPI',
  merchant: '',
  project: '',
  reference: '',
  note: '',
  recurring: false,
  linkedExpenseId,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});
describe('accounting', () => {
  it('deducts refunds and calculates net cashflow', () => {
    expect(
      summarize([
        make('a', 'expense', 200000, '2026-10-01'),
        make('b', 'refund', 50000, '2026-10-02'),
        make('c', 'income', 300000, '2026-10-03'),
      ]),
    ).toMatchObject({
      grossOutflow: 200000,
      refundCredits: 50000,
      netSpend: 150000,
      totalInflow: 300000,
      netCashflow: 150000,
    });
  });
  it('allows negative spend', () => {
    expect(summarize([make('r', 'refund', 50000, '2026-11-01')]).netSpend).toBe(-50000);
  });
  it('attributes linked refunds to original month only in adjusted view', () => {
    const ts = [make('a', 'expense', 200000, '2026-10-01'), make('r', 'refund', 50000, '2026-11-05', 'a')];
    expect(summarize(scopedTransactions(ts, '2026-10-01', '2026-10-31', 'adjusted')).netSpend).toBe(150000);
    expect(summarize(scopedTransactions(ts, '2026-11-01', '2026-11-30', 'cash')).refundCredits).toBe(50000);
    expect(scopedTransactions(ts, '2026-11-01', '2026-11-30', 'adjusted')).toHaveLength(0);
  });
  it('handles zero baseline and integer paise', () => {
    expect(pctDelta(100, 0)).toBeNull();
    expect(toPaise('10.25')).toBe(1025);
  });
});
