import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, X, Zap } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_MODES,
  type PaymentMode,
  type Transaction,
  type TransactionType,
} from '../types/finance';
import {
  addDays,
  addMonths,
  linkedExpenseEditError,
  linkedRefundTotal,
  newId,
  rupees,
  today,
  toPaise,
} from '../lib/finance';
import { lastPaymentMode, pastDescriptions, previousMatch, quickFills, rankByUse } from '../lib/suggestions';

interface Props {
  open: boolean;
  onClose: () => void;
  onSave: (t: Transaction) => Promise<unknown>;
  editing: Transaction | null;
  transactions: Transaction[];
}

const categoriesFor = (t: TransactionType): readonly string[] =>
  t === 'income' ? INCOME_CATEGORIES : t === 'refund' ? ['Refund'] : EXPENSE_CATEGORIES;

/** A row of tappable options that shows the most-used few and folds the rest behind "More". */
function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  visible,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  visible: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded || options.length <= visible + 1 ? options : options.slice(0, visible);
  // Always show the selected option, even when it is folded away.
  const list = shown.includes(value) ? shown : [...shown, value];
  return (
    <fieldset>
      <legend className="text-sm font-semibold mb-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {list.map((o) => (
          <button
            type="button"
            key={o}
            aria-pressed={o === value}
            onClick={() => onChange(o)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${o === value ? 'border-teal-600 bg-teal-50 text-teal-800 font-semibold dark:bg-teal-950 dark:text-teal-300' : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
          >
            {o}
          </button>
        ))}
        {options.length > list.length && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="rounded-full px-3 py-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            +{options.length - list.length} more
          </button>
        )}
      </div>
    </fieldset>
  );
}

export default function TransactionModal({ open, onClose, onSave, editing, transactions }: Props) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [context, setContext] = useState<'personal' | 'business'>('personal');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [merchant, setMerchant] = useState('');
  const [project, setProject] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [nextDueDate, setNextDueDate] = useState('');
  const [linkedExpenseId, setLinkedExpenseId] = useState('');
  const [showMore, setShowMore] = useState(false);
  // Once you pick a category yourself, typing a description no longer changes it.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  const defaultCategory = (t: TransactionType) =>
    rankByUse(
      categoriesFor(t),
      transactions.filter((x) => x.type === t).map((x) => x.category),
    )[0];

  useEffect(() => {
    if (!open) return;
    const t = editing?.type ?? 'expense';
    setType(t);
    setAmount(editing ? String(editing.amountPaise / 100) : '');
    setDate(editing?.date ?? today());
    setDescription(editing?.description ?? '');
    setCategory(editing?.category ?? defaultCategory(t));
    setContext(editing?.context ?? 'personal');
    setPaymentMode(editing?.paymentMode ?? lastPaymentMode(transactions) ?? 'UPI');
    setMerchant(editing?.merchant ?? '');
    setProject(editing?.project ?? '');
    setReference(editing?.reference ?? '');
    setNote(editing?.note ?? '');
    setRecurring(editing?.recurring ?? false);
    setNextDueDate(editing?.nextDueDate ?? '');
    setLinkedExpenseId(editing?.linkedExpenseId ?? '');
    setCategoryTouched(Boolean(editing));
    // When editing, open "More details" if anything in it is filled in.
    setShowMore(
      Boolean(
        editing &&
          (editing.context === 'business' ||
            editing.merchant ||
            editing.project ||
            editing.reference ||
            editing.note ||
            editing.recurring),
      ),
    );
    setError('');
    setSavedNote('');
    // Only reset when the form opens or switches record, not on every data refresh.
  }, [open, editing]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, busy, onClose]);

  const fills = useMemo(() => quickFills(transactions, type), [transactions, type]);
  const rankedCategories = useMemo(
    () =>
      rankByUse(
        categoriesFor(type),
        transactions.filter((t) => t.type === type).map((t) => t.category),
      ),
    [transactions, type],
  );
  const rankedModes = useMemo(
    () =>
      rankByUse(
        PAYMENT_MODES,
        transactions.map((t) => t.paymentMode),
      ),
    [transactions],
  );
  const suggestions = useMemo(() => pastDescriptions(transactions, type), [transactions, type]);

  if (!open) return null;

  // An expense that already has refunds linked to it must stay an expense.
  const linkedTotal = editing?.type === 'expense' ? linkedRefundTotal(transactions, editing.id) : 0;
  const typeLocked = linkedTotal > 0;
  const changeType = (t: TransactionType) => {
    if (typeLocked && t !== 'expense') return;
    setType(t);
    setCategory(defaultCategory(t));
    setCategoryTouched(false);
    setLinkedExpenseId('');
  };

  const changeDescription = (value: string) => {
    setDescription(value);
    // Typing something you've recorded before fills in how you recorded it last time.
    const match = previousMatch(transactions, type, value);
    if (match && !editing) {
      if (!categoryTouched) setCategory(match.category);
      setPaymentMode(match.paymentMode);
      setContext(match.context);
      if (!merchant) setMerchant(match.merchant);
      if (!project) setProject(match.project);
    }
  };

  const moreCount = [
    context === 'business',
    merchant,
    project,
    reference,
    note,
    type === 'expense' && recurring,
  ].filter(Boolean).length;

  const resetForNext = () => {
    setAmount('');
    setDescription('');
    setCategory(defaultCategory(type));
    setCategoryTouched(false);
    setMerchant('');
    setProject('');
    setReference('');
    setNote('');
    setRecurring(false);
    setNextDueDate('');
    setLinkedExpenseId('');
    amountRef.current?.focus();
  };

  const submit = async (e: React.FormEvent, addAnother = false) => {
    e.preventDefault();
    setError('');
    setSavedNote('');
    try {
      const paise = toPaise(amount);
      if (!description.trim()) throw new Error('Add a short description');
      if (type === 'refund' && linkedExpenseId) {
        const expense = transactions.find((t) => t.id === linkedExpenseId && t.type === 'expense');
        if (!expense) throw new Error('Linked expense was not found');
        if (linkedRefundTotal(transactions, linkedExpenseId, editing?.id) + paise > expense.amountPaise)
          throw new Error('Linked refunds cannot exceed the original expense');
      }
      const editError = linkedExpenseEditError(transactions, editing, { type, amountPaise: paise });
      if (editError) throw new Error(editError);
      if (type === 'expense' && recurring && !nextDueDate)
        throw new Error('Pick the next due date for this recurring expense, or untick recurring');
      const now = new Date().toISOString();
      const t: Transaction = {
        id: editing?.id ?? newId(),
        type,
        amountPaise: paise,
        date,
        description: description.trim(),
        category,
        context,
        paymentMode,
        merchant: merchant.trim(),
        project: project.trim(),
        reference: reference.trim(),
        note: note.trim(),
        recurring: type === 'expense' && recurring,
        nextDueDate: type === 'expense' && recurring && nextDueDate ? nextDueDate : undefined,
        linkedExpenseId: type === 'refund' && linkedExpenseId ? linkedExpenseId : undefined,
        createdAt: editing?.createdAt ?? now,
        updatedAt: now,
      };
      setBusy(true);
      await onSave(t);
      if (addAnother) {
        setSavedNote(`Saved “${t.description}” · ${rupees(t.amountPaise)}`);
        resetForNext();
      } else onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const yesterday = addDays(today(), -1);
  const amountLabel =
    type === 'income' ? 'Amount received' : type === 'refund' ? 'Amount refunded' : 'Amount spent';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/65 sm:p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-title"
        className="w-full max-w-xl max-h-[94vh] overflow-y-auto panel !rounded-b-none sm:!rounded-2xl shadow-2xl"
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-[#121214] flex justify-between items-center px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 id="transaction-title" className="font-extrabold text-lg">
            {editing ? 'Edit transaction' : 'New transaction'}
          </h2>
          <button className="btn-outline !p-2" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <form onSubmit={(e) => void submit(e)} className="p-5 space-y-5">
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900"
            role="group"
            aria-label="Type"
          >
            {(['expense', 'income', 'refund'] as const).map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={type === t}
                onClick={() => changeType(t)}
                disabled={typeLocked && t !== 'expense'}
                className={`rounded-lg py-2 text-sm font-semibold capitalize ${type === t ? 'bg-white dark:bg-zinc-800 shadow-sm text-teal-800 dark:text-teal-300' : 'muted'}`}
              >
                {t}
              </button>
            ))}
          </div>
          {typeLocked && (
            <p className="muted text-xs -mt-3">
              {rupees(linkedTotal)} in refunds is linked to this expense, so it must stay an expense of at
              least that amount.
            </p>
          )}

          <label className="block">
            <span className="text-sm font-semibold">{amountLabel}</span>
            <span className="mt-1 flex items-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus-within:ring-2 focus-within:ring-teal-500/40 focus-within:border-teal-600">
              <span className="pl-4 text-2xl font-bold muted">₹</span>
              <input
                ref={amountRef}
                autoFocus
                required
                className="w-full bg-transparent px-2 py-3 text-3xl font-bold number outline-none"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </span>
          </label>

          {!editing && fills.length > 0 && (
            <div>
              <p className="eyebrow mb-2 flex items-center gap-1">
                <Zap size={13} /> Quick fill
              </p>
              <div className="flex flex-wrap gap-2">
                {fills.map((f) => (
                  <button
                    type="button"
                    key={`${f.description}|${f.category}`}
                    onClick={() => {
                      setDescription(f.description);
                      setAmount(String(f.amountPaise / 100));
                      setCategory(f.category);
                      setCategoryTouched(true);
                      setPaymentMode(f.paymentMode);
                    }}
                    className="text-xs rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 py-2 hover:bg-teal-50 dark:hover:bg-teal-950"
                  >
                    {f.description} · {rupees(f.amountPaise)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block text-sm font-semibold">
            {type === 'income' ? 'From / for' : 'What was it?'}
            <input
              required
              maxLength={150}
              className="field mt-1"
              list="artha-descriptions"
              value={description}
              onChange={(e) => changeDescription(e.target.value)}
              placeholder={
                type === 'income'
                  ? 'e.g. Salary, client payment'
                  : type === 'refund'
                    ? 'e.g. Amazon return'
                    : 'e.g. Groceries, rent, coffee'
              }
            />
            <datalist id="artha-descriptions">
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>

          {type === 'refund' ? (
            <label className="block text-sm font-semibold">
              Refund for
              <select
                className="field mt-1"
                value={linkedExpenseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setLinkedExpenseId(id);
                  const parent = transactions.find((t) => t.id === id);
                  if (parent) {
                    setContext(parent.context);
                    setPaymentMode(parent.paymentMode);
                    if (!description.trim()) setDescription(`Refund: ${parent.description}`);
                  }
                }}
              >
                <option value="">Not linked to an expense</option>
                {transactions
                  .filter((t) => t.type === 'expense')
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.date} · {t.description} · {rupees(t.amountPaise)}
                    </option>
                  ))}
              </select>
              <span className="block muted text-xs font-normal mt-1">
                Linking lets Artha take the refund off that expense’s category.
              </span>
            </label>
          ) : (
            <ChipGroup
              label="Category"
              options={rankedCategories}
              value={category}
              onChange={(c) => {
                setCategory(c);
                setCategoryTouched(true);
              }}
              visible={6}
            />
          )}

          <ChipGroup
            label={type === 'income' ? 'Received via' : 'Paid with'}
            options={rankedModes}
            value={paymentMode}
            onChange={setPaymentMode}
            visible={4}
          />

          <fieldset>
            <legend className="text-sm font-semibold mb-2">Date</legend>
            <div className="flex flex-wrap items-center gap-2">
              {[
                [today(), 'Today'],
                [yesterday, 'Yesterday'],
              ].map(([d, l]) => (
                <button
                  type="button"
                  key={l}
                  aria-pressed={date === d}
                  onClick={() => setDate(d)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${date === d ? 'border-teal-600 bg-teal-50 text-teal-800 font-semibold dark:bg-teal-950 dark:text-teal-300' : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                >
                  {l}
                </button>
              ))}
              <input
                required
                aria-label="Date"
                className={`field !w-auto !py-1.5 !rounded-full text-sm ${date !== today() && date !== yesterday ? '!border-teal-600' : ''}`}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </fieldset>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold"
            >
              <span>
                More details
                <span className="muted font-normal">
                  {moreCount > 0
                    ? ` · ${moreCount} added`
                    : type === 'expense'
                      ? ' · business, recurring, notes…'
                      : ' · business, notes…'}
                </span>
              </span>
              <ChevronDown size={18} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
            </button>
            {showMore && (
              <div className="px-4 pb-4 space-y-4 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <div>
                  <p className="text-sm font-semibold mb-2">This is</p>
                  <div className="flex gap-2">
                    {(['personal', 'business'] as const).map((c) => (
                      <button
                        type="button"
                        key={c}
                        aria-pressed={context === c}
                        onClick={() => setContext(c)}
                        className={`btn-outline flex-1 capitalize ${context === c ? '!border-teal-600 !bg-teal-50 dark:!bg-teal-950' : ''}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                {type === 'expense' && (
                  <div className="space-y-3">
                    <label className="flex gap-2 items-center text-sm">
                      <input
                        type="checkbox"
                        checked={recurring}
                        onChange={(e) => {
                          setRecurring(e.target.checked);
                          // Suggest the same day next month.
                          if (e.target.checked && !nextDueDate) setNextDueDate(addMonths(date, 1));
                        }}
                      />
                      Repeats every month (rent, bills, subscriptions)
                    </label>
                    {recurring && (
                      <label className="block text-sm font-semibold">
                        Next due
                        <input
                          type="date"
                          className="field mt-1"
                          value={nextDueDate}
                          onChange={(e) => setNextDueDate(e.target.value)}
                        />
                      </label>
                    )}
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="text-sm font-semibold">
                    {type === 'income' ? 'Payer' : 'Merchant'}
                    <input
                      className="field mt-1"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      placeholder={type === 'income' ? 'Employer, client, platform' : 'Store or app'}
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Project / client
                    <input
                      className="field mt-1"
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                      placeholder="Optional"
                    />
                  </label>
                </div>
                <label className="block text-sm font-semibold">
                  Reference
                  <input
                    className="field mt-1"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="UPI ref or card nickname. Never full card details"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Notes
                  <textarea
                    className="field mt-1"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Anything to remember"
                  />
                </label>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {savedNote && (
            <p role="status" className="text-sm text-teal-700 dark:text-teal-400">
              {savedNote}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 -mb-5 px-5 py-4 bg-white dark:bg-[#121214] flex flex-wrap justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800">
            {!editing && (
              <button
                type="button"
                disabled={busy}
                className="btn-outline mr-auto"
                onClick={(e) => void submit(e, true)}
              >
                Save & add another
              </button>
            )}
            <button type="button" className="btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button disabled={busy} type="submit" className="btn-primary">
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
