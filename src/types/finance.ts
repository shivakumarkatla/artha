export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'SaaS & Digital Tools',
  'Tech & Gear',
  'Utilities',
  'Transit & Commute',
  'Learning & Books',
  'Personal Care',
  'Groceries',
  'Housing',
  'Healthcare',
  'Marketing',
  'Other Expense',
] as const;
export const INCOME_CATEGORIES = [
  'Freelance / Client',
  'Digital Products',
  'Stipend',
  'Investments',
  'Salary',
  'Gift',
  'Other Income',
] as const;
export const PAYMENT_MODES = [
  'UPI',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'Cash',
  'Bank Transfer',
  'Wallet',
  'Other',
] as const;
export type TransactionType = 'expense' | 'income' | 'refund';
export type Context = 'personal' | 'business';
export type PaymentMode = (typeof PAYMENT_MODES)[number];
export type Category = (typeof EXPENSE_CATEGORIES)[number] | (typeof INCOME_CATEGORIES)[number];
export interface Transaction {
  id: string;
  type: TransactionType;
  amountPaise: number;
  date: string;
  description: string;
  category: string;
  context: Context;
  paymentMode: PaymentMode;
  merchant: string;
  project: string;
  reference: string;
  note: string;
  recurring: boolean;
  nextDueDate?: string;
  linkedExpenseId?: string;
  createdAt: string;
  updatedAt: string;
}
export type AccountingView = 'cash' | 'adjusted';
export interface FilterState {
  search: string;
  type: 'all' | TransactionType;
  category: string;
  paymentMode: string;
  context: 'all' | Context;
  sort: 'newest' | 'oldest' | 'largest';
}
export interface MonthlySummary {
  grossOutflow: number;
  refundCredits: number;
  netSpend: number;
  totalInflow: number;
  netCashflow: number;
  savingsRate: number | null;
  expenseCount: number;
}
export interface Preferences {
  id: 'main';
  monthlyBudgetPaise: number;
  theme: 'light' | 'dark';
  accountingView: AccountingView;
  /** Optional monthly limit per expense category, in paise. Missing = no limit. */
  categoryBudgets?: Record<string, number>;
}
export interface Backup {
  app: 'artha';
  version: 1;
  exportedAt: string;
  transactions: Transaction[];
  preferences: Preferences;
}
