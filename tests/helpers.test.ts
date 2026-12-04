import { describe, it, expect } from 'vitest';
import {
  addMonths,
  categorySpend,
  elapsedDays,
  linkedExpenseEditError,
  newId,
  paceStatus,
  priorWindow,
} from '../src/lib/finance';
import type { Transaction } from '../src/types/finance';

const make = (
  id: string,
  type: Transaction['type'],
  amountPaise: number,
  linkedExpenseId?: string,
): Transaction => ({
  id,
  type,
  amountPaise,
  date: '2026-10-01',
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

describe('newId', () => {
  it('produces UUID-shaped ids even without crypto.randomUUID', () => {
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const a = newId();
      expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(newId()).not.toBe(a);
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});

describe('priorWindow', () => {
  it('compares a month in progress with the same days of last month', () => {
    expect(priorWindow('2026-11-01', '2026-11-30', '2026-11-05', true)).toEqual({
      start: '2026-10-01',
      end: '2026-10-05',
      partial: true,
    });
  });
  it('uses the whole previous month once the month is over', () => {
    expect(priorWindow('2026-10-01', '2026-10-31', '2026-11-27', true)).toEqual({
      start: '2026-09-01',
      end: '2026-09-30',
      partial: false,
    });
  });
  it('clamps to a shorter previous month', () => {
    expect(priorWindow('2026-03-01', '2026-03-31', '2026-03-30', true).end).toBe('2026-02-28');
  });
  it('shifts custom ranges back by their length', () => {
    expect(priorWindow('2026-11-11', '2026-11-20', '2026-12-01', false)).toEqual({
      start: '2026-11-01',
      end: '2026-11-10',
      partial: false,
    });
  });
  it('counts elapsed days', () => {
    expect(elapsedDays('2026-11-01', '2026-11-30', '2026-11-05')).toBe(5);
    expect(elapsedDays('2026-12-01', '2026-12-31', '2026-11-05')).toBe(0);
  });
});

describe('addMonths', () => {
  it('clamps to the end of shorter months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
  });
});

describe('linkedExpenseEditError', () => {
  const expense = make('e', 'expense', 100000);
  const all = [expense, make('r', 'refund', 40000, 'e')];
  it('blocks changing the type of an expense with refunds', () => {
    expect(linkedExpenseEditError(all, expense, { type: 'income', amountPaise: 100000 })).toMatch(/type/);
  });
  it('blocks lowering the amount below linked refunds', () => {
    expect(linkedExpenseEditError(all, expense, { type: 'expense', amountPaise: 30000 })).toMatch(
      /cannot be less/,
    );
  });
  it('allows safe edits and unlinked expenses', () => {
    expect(linkedExpenseEditError(all, expense, { type: 'expense', amountPaise: 40000 })).toBeNull();
    expect(linkedExpenseEditError([expense], expense, { type: 'income', amountPaise: 1 })).toBeNull();
  });
});

describe('categorySpend', () => {
  it('subtracts linked refunds from the original category', () => {
    const food = { ...make('f', 'expense', 50000), category: 'Food & Dining' };
    const rent = { ...make('h', 'expense', 1000000), category: 'Housing' };
    const refund = make('r', 'refund', 20000, 'f');
    const standalone = make('s', 'refund', 9900);
    expect(categorySpend([food, rent, refund, standalone], [food, rent, refund, standalone])).toEqual({
      'Food & Dining': 30000,
      Housing: 1000000,
    });
  });
});

describe('paceStatus', () => {
  it('classifies spend against a limit and an even pace', () => {
    expect(paceStatus(100, 0, 5, 30)).toBe('none');
    expect(paceStatus(3100, 3000, 30, 30)).toBe('over-budget');
    expect(paceStatus(1500, 3000, 10, 30)).toBe('over-pace');
    expect(paceStatus(1000, 3000, 10, 30)).toBe('on-track');
    expect(paceStatus(1050, 3000, 10, 30)).toBe('over-pace');
    expect(paceStatus(2900, 3000, 30, 30)).toBe('on-track');
  });
});
