import Dexie, { type Table } from 'dexie';
import type { Transaction, Preferences, Backup } from '../types/finance';
import { isValidDate } from './finance';
class ArthaDB extends Dexie {
  transactions!: Table<Transaction, string>;
  preferences!: Table<Preferences, string>;
  constructor() {
    super('artha-finance-v1');
    this.version(1).stores({
      transactions: 'id,date,type,category,context,paymentMode,linkedExpenseId,createdAt',
      preferences: 'id',
    });
  }
}
export const db = new ArthaDB();
export const defaults: Preferences = {
  id: 'main',
  monthlyBudgetPaise: 3500000,
  theme: 'light',
  accountingView: 'cash',
};
export async function loadData() {
  const [transactions, preferences] = await Promise.all([
    db.transactions.toArray(),
    db.preferences.get('main'),
  ]);
  return { transactions, preferences: preferences ?? defaults };
}
export async function saveTransaction(t: Transaction) {
  await db.transactions.put(t);
}
export async function deleteTransaction(id: string) {
  const linked = await db.transactions.where('linkedExpenseId').equals(id).count();
  if (linked) throw new Error('This expense has linked refunds. Remove or reassign those refunds first.');
  await db.transactions.delete(id);
}
export async function savePreferences(p: Preferences) {
  await db.preferences.put(p);
}
const textFields = [
  'id',
  'type',
  'date',
  'description',
  'category',
  'context',
  'paymentMode',
  'merchant',
  'project',
  'reference',
  'note',
  'createdAt',
  'updatedAt',
] as const;
export function validateBackup(input: unknown): Backup {
  if (!input || typeof input !== 'object') throw new Error('Invalid backup file');
  const b = input as Partial<Backup>;
  if (b.app !== 'artha' || b.version !== 1 || !Array.isArray(b.transactions) || !b.preferences)
    throw new Error('Unsupported backup format');
  const ids = new Set<string>();
  for (const t of b.transactions) {
    if (
      !t ||
      typeof t !== 'object' ||
      textFields.some((k) => typeof t[k] !== 'string') ||
      !isValidDate(t.date) ||
      !['expense', 'income', 'refund'].includes(t.type) ||
      !['personal', 'business'].includes(t.context) ||
      ![
        'UPI',
        'Debit Card',
        'Credit Card',
        'Net Banking',
        'Cash',
        'Bank Transfer',
        'Wallet',
        'Other',
      ].includes(t.paymentMode) ||
      !Number.isSafeInteger(t.amountPaise) ||
      t.amountPaise <= 0 ||
      typeof t.recurring !== 'boolean' ||
      (t.nextDueDate !== undefined && !isValidDate(t.nextDueDate)) ||
      (t.linkedExpenseId !== undefined && typeof t.linkedExpenseId !== 'string')
    )
      throw new Error('Backup contains an invalid transaction');
    if (ids.has(t.id)) throw new Error('Backup contains duplicate IDs');
    ids.add(t.id);
  }
  for (const t of b.transactions) {
    if (t.linkedExpenseId) {
      const parent = b.transactions.find((x) => x.id === t.linkedExpenseId);
      if (!parent || parent.type !== 'expense' || t.type !== 'refund')
        throw new Error('Backup has broken refund links');
    }
  }
  const p = b.preferences;
  if (
    p.id !== 'main' ||
    !Number.isSafeInteger(p.monthlyBudgetPaise) ||
    p.monthlyBudgetPaise < 0 ||
    !['light', 'dark'].includes(p.theme) ||
    !['cash', 'adjusted'].includes(p.accountingView) ||
    (p.categoryBudgets !== undefined &&
      (typeof p.categoryBudgets !== 'object' ||
        p.categoryBudgets === null ||
        Object.values(p.categoryBudgets).some((v) => !Number.isSafeInteger(v) || v < 0)))
  )
    throw new Error('Invalid backup settings');
  return b as Backup;
}
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', db.transactions, db.preferences, async () => {
    await db.transactions.clear();
    await db.preferences.clear();
    await db.transactions.bulkPut(b.transactions);
    await db.preferences.put(b.preferences);
  });
}
