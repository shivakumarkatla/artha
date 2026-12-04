import { useCallback, useEffect, useState } from 'react';
import {
  loadData,
  saveTransaction,
  deleteTransaction,
  savePreferences,
  restoreBackup,
  defaults,
} from '../lib/db';
import type { Transaction, Preferences, Backup } from '../types/finance';
export function useExpenses() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const data = await loadData();
      setTransactions(data.transactions);
      setPreferences(data.preferences);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return undefined;
  }, [refresh]);
  const run = async (task: () => Promise<unknown>) => {
    try {
      await task();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };
  return {
    transactions,
    preferences,
    loading,
    error,
    clearError: () => setError(''),
    refresh,
    upsert: (t: Transaction) => run(() => saveTransaction(t)),
    remove: (id: string) => run(() => deleteTransaction(id)),
    updatePreferences: (p: Preferences) => run(() => savePreferences(p)),
    restore: (b: Backup) => run(() => restoreBackup(b)),
  };
}
