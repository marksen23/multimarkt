import { useCallback, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { expensesApi, type Expense, type ExpenseCategory } from '../api/expenses';
import { receiptsApi } from '../api/receipts';
import type { SalesOverview } from '../api/sales';
import { formatEuro } from '../lib/format';
import { EXPENSE_CATEGORIES, expenseCategoryLabel, inRange, parseExpenseAmount } from '../sales/expense';
import { receiptFileError } from '../sales/receipt';
import { Button, Card, Field, Icon, Notice, SectionLabel, Sheet, inputClass } from '../ui';
import { ReceiptList } from './ReceiptList';
import { ReceiptPicker } from './ReceiptPicker';

const COLLAPSED_COUNT = 5;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.body.message : fallback;
}

function formatDay(iso: string): string {
  return iso.split('-').reverse().join('.');
}

function todayIso(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

/** Ausgaben ohne Artikelbezug im gewählten Zeitraum. Ein Tipp auf eine Zeile öffnet sie zum Ändern. */
export function ExpensesSection({
  expenses,
  from,
  to,
  onChanged,
}: {
  expenses: SalesOverview['expenses'];
  from: string | null;
  to: string | null;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [outside, setOutside] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);

  const edit = (expense: Expense | null) => {
    setOutside(null);
    setEditing(expense);
    setOpen(true);
  };
  const done = (savedOn: string | null) => {
    setOpen(false);
    setOutside(savedOn && !inRange(savedOn, from, to) ? savedOn : null);
    onChanged();
  };

  const { items } = expenses;
  const visible = showAll ? items : items.slice(0, COLLAPSED_COUNT);

  return (
    <section aria-label="Ausgaben" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel>Ausgaben ({items.length})</SectionLabel>
        <Button size="sm" variant="secondary" icon="plus" onClick={() => edit(null)}>
          Ausgabe
        </Button>
      </div>
      <p className="text-label font-normal text-ink-muted">
        Hier gehört hinein, was zu keinem einzelnen Artikel gehört, etwa Kartons oder Fahrten. Einkauf, Gebühren und
        Versand eines Artikels stehen schon beim Verkauf.
      </p>
      {outside && (
        <Notice tone="info">
          Gespeichert mit Datum {formatDay(outside)}. Das liegt außerhalb des gewählten Zeitraums.
        </Notice>
      )}
      {items.length > 0 && (
        <Card className="divide-y divide-line overflow-hidden">
          {visible.map((expense) => (
            <button
              key={expense.id}
              type="button"
              onClick={() => edit(expense)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-hover"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body text-ink truncate">
                  {expense.note ?? expenseCategoryLabel(expense.category)}
                </span>
                <span className="block text-label font-normal text-ink-muted tabular-nums">
                  {formatDay(expense.spentOn)}
                  {expense.note ? ` · ${expenseCategoryLabel(expense.category)}` : ''}
                  {expense.receiptCount > 0 &&
                    ` · ${expense.receiptCount} ${expense.receiptCount === 1 ? 'Beleg' : 'Belege'}`}
                </span>
              </span>
              <span className="shrink-0 text-body font-bold text-ink tabular-nums">{formatEuro(expense.amountEur)}</span>
              <Icon name="chevronRight" className="text-ink-faint" />
            </button>
          ))}
        </Card>
      )}
      {items.length > visible.length && (
        <Button size="sm" variant="ghost" block onClick={() => setShowAll(true)}>
          Alle {items.length} zeigen
        </Button>
      )}
      <Sheet open={open} onClose={close} title={editing ? 'Ausgabe ändern' : 'Neue Ausgabe'}>
        {open && (
          <ExpenseForm
            expense={editing}
            onDone={done}
            onCreated={setEditing}
            onChanged={onChanged}
          />
        )}
      </Sheet>
    </section>
  );
}

function ExpenseForm({
  expense,
  onDone,
  onCreated,
  onChanged,
}: {
  expense: Expense | null;
  onDone: (savedOn: string | null) => void;
  /** Die Ausgabe steht, ihr Beleg aber nicht: im selben Sheet weiter bearbeiten. */
  onCreated: (expense: Expense) => void;
  onChanged: () => void;
}) {
  const [amount, setAmount] = useState(
    expense ? expense.amountEur.toLocaleString('de-DE', { minimumFractionDigits: 2 }) : '',
  );
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? todayIso());
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'packaging');
  const [note, setNote] = useState(expense?.note ?? '');
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const amountEur = parseExpenseAmount(amount);

  const save = async () => {
    if (amountEur == null) return;
    setBusy('save');
    setError(null);
    const body = { spentOn, amountEur, category, note: note.trim() || null };
    try {
      if (expense) {
        await expensesApi.update(expense.id, body);
      } else {
        const created = await expensesApi.create(body);
        if (file) {
          try {
            await receiptsApi.add({ expenseId: created.id }, file);
          } catch (e) {
            setFile(null);
            setError(`Die Ausgabe ist gespeichert, der Beleg nicht. ${errorMessage(e, 'Versuche es noch einmal.')}`);
            setBusy(null);
            onCreated(created);
            onChanged();
            return;
          }
        }
      }
      onDone(spentOn);
    } catch (e) {
      setError(errorMessage(e, 'Die Ausgabe ließ sich nicht speichern.'));
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!expense) return;
    setBusy('remove');
    setError(null);
    try {
      await expensesApi.remove(expense.id);
      onDone(null);
    } catch (e) {
      setError(errorMessage(e, 'Die Ausgabe ließ sich nicht löschen.'));
      setBusy(null);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag (€)" error={amount.trim() && amountEur == null ? 'Zum Beispiel 12,50' : null}>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <Field label="Datum">
          <input
            type="date"
            min="2000-01-01"
            max={todayIso()}
            value={spentOn}
            onChange={(event) => setSpentOn(event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <Field label="Art">
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
          className={inputClass}
        >
          {EXPENSE_CATEGORIES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Notiz (optional)">
        <input
          type="text"
          maxLength={500}
          placeholder="z. B. 20 Kartons"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={inputClass}
        />
      </Field>
      {expense ? (
        <ReceiptList owner={{ expenseId: expense.id }} onChanged={onChanged} />
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-label font-normal text-ink-muted">
            {file ? file.name : 'Foto oder PDF, freiwillig'}
          </span>
          <ReceiptPicker
            label={file ? 'Anderer Beleg' : 'Beleg'}
            disabled={busy !== null}
            onPick={(picked) => {
              const problem = receiptFileError(picked);
              setError(problem);
              if (!problem) setFile(picked);
            }}
          />
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" block loading={busy === 'save'} disabled={busy !== null || amountEur == null || !spentOn}>
        Speichern
      </Button>
      {expense && (
        <Button
          variant="ghost"
          block
          icon="trash"
          loading={busy === 'remove'}
          disabled={busy !== null}
          onClick={() => void remove()}
        >
          {expense.receiptCount > 0 ? 'Ausgabe mit Belegen löschen' : 'Ausgabe löschen'}
        </Button>
      )}
    </form>
  );
}
