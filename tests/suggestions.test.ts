import { describe, it, expect } from 'vitest';
import {
  lastPaymentMode,
  pastDescriptions,
  previousMatch,
  quickFills,
  rankByUse,
} from '../src/lib/suggestions';
import type { Transaction } from '../src/types/finance';

let n = 0;
const make = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  type: 'expense',
  amountPaise: 10000,
  date: '2026-11-20',
  description: 'Test',
  category: 'Other Expense',
  context: 'personal',
  paymentMode: 'UPI',
  merchant: '',
  project: '',
  reference: '',
  note: '',
  recurring: false,
  createdAt: `2026-11-20T00:00:${String(n).padStart(2, '0')}Z`,
  updatedAt: '2026-11-20T00:00:00Z',
  ...over,
});

describe('quickFills', () => {
  it('learns repeated entries, using the latest amount, and tops up with defaults', () => {
    const all = [
      make({ description: 'Metro', category: 'Transit & Commute', amountPaise: 4000, date: '2026-11-01' }),
      make({ description: 'metro ', category: 'Transit & Commute', amountPaise: 4500, date: '2026-11-10' }),
      make({ description: 'One-off', amountPaise: 99900 }),
    ];
    const fills = quickFills(all, 'expense', 4, '2026-11-27');
    expect(fills[0]).toMatchObject({ description: 'metro ', amountPaise: 4500 });
    expect(fills).toHaveLength(4);
    expect(fills.some((f) => f.description === 'One-off')).toBe(false);
  });
  it('ignores entries older than 90 days and has no defaults for income', () => {
    const all = [
      make({ type: 'income', description: 'Salary', date: '2026-01-01' }),
      make({ type: 'income', description: 'Salary', date: '2026-02-01' }),
    ];
    expect(quickFills(all, 'income', 4, '2026-11-27')).toEqual([]);
  });
});

describe('rankByUse', () => {
  it('puts most-used first and keeps the rest in order', () => {
    expect(rankByUse(['A', 'B', 'C', 'D'] as const, ['C', 'C', 'B'])).toEqual(['C', 'B', 'A', 'D']);
  });
});

describe('form memory', () => {
  const all = [
    make({ description: 'Rent', category: 'Housing', paymentMode: 'Bank Transfer', date: '2026-10-02' }),
    make({ description: 'Rent', category: 'Housing', paymentMode: 'Net Banking', date: '2026-11-02' }),
    make({ description: 'Coffee', paymentMode: 'Cash', date: '2026-11-01' }),
  ];
  it('finds the latest entry with the same description', () => {
    expect(previousMatch(all, 'expense', ' rent')?.paymentMode).toBe('Net Banking');
    expect(previousMatch(all, 'income', 'rent')).toBeNull();
  });
  it('remembers the last payment method used', () => {
    expect(lastPaymentMode(all)).toBe('Cash');
    expect(lastPaymentMode([])).toBeNull();
  });
  it('lists distinct descriptions, newest first', () => {
    expect(pastDescriptions(all, 'expense')).toEqual(['Rent', 'Coffee']);
  });
});
