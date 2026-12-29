'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

import {
  deletePayment,
  excludeFromPeriod,
  includeInPeriod,
  recordPayment,
  updatePayment,
} from '@/app/actions/payments';
import { setPaymentNote } from '@/app/actions/people';
import { formatShortDate, today } from '@/lib/dates';
import { centsToInput, formatCents } from '@/lib/money';
import {
  PAYMENT_METHODS,
  paymentMethodLabel,
  type Payment,
  type PaymentMethod,
  type Role,
} from '@/lib/types';

import { Button, Chip, inputClasses } from './ui';
import { useToast } from './toast';

export interface PaymentPersonRow {
  id: string;
  name: string;
  role: Role;
  /** His usual monthly amount, or null if he hasn't got one set. */
  expectedCents: number | null;
  /** How he is usually paid, or null if nobody has said. */
  usualMethod: PaymentMethod | null;
  /** His standing payment note, if he has one. */
  note: string | null;
  paidCents: number;
  payments: Payment[];
  /** How he turned up over this period, per programme he is on. */
  attendance: { label: string; percent: number; attended: number; expected: number }[];
}

/**
 * One period's ledger: every paid man, what he usually gets, what he actually
 * got, and the payments themselves. A row with nothing against it is simply
 * unpaid — there is no "unpaid" record to create.
 */
export function PaymentBoard({
  periodId,
  rows,
  excluded = [],
}: {
  periodId: string;
  rows: PaymentPersonRow[];
  /** Men left out of this period in particular. Usually none. */
  excluded?: PaymentPersonRow[];
}) {
  if (rows.length === 0 && excluded.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-[15px] text-ink-secondary">
        Nobody is marked as getting paid yet. Tick &ldquo;Gets paid&rdquo; on a person under
        People.
      </p>
    );
  }

  const unpaid = rows.filter((row) => row.payments.length === 0);
  const paid = rows.filter((row) => row.payments.length > 0);

  return (
    <>
      <Section title={`Not paid yet (${unpaid.length})`} rows={unpaid} periodId={periodId} />
      <Section title={`Paid (${paid.length})`} rows={paid} periodId={periodId} />
      {excluded.length > 0 ? (
        <ExcludedSection rows={excluded} periodId={periodId} />
      ) : null}
    </>
  );
}

/**
 * The men left out of this period.
 *
 * Kept on screen rather than simply vanishing: an exception you cannot see is
 * one you cannot undo, and next month somebody would be wondering where he
 * went. Nothing here counts towards the totals.
 */
function ExcludedSection({ rows, periodId }: { rows: PaymentPersonRow[]; periodId: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function putBack(personId: string) {
    startTransition(async () => {
      try {
        await includeInPeriod(periodId, personId);
        router.refresh();
      } catch {
        toast("Couldn't put him back.");
      }
    });
  }

  return (
    <section className="px-4">
      <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">
        Not this period ({rows.length})
      </h2>
      <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
        {rows.map((row) => (
          <div key={row.id} className="flex min-h-[2.75rem] items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1 truncate text-[17px] text-ink-tertiary">
              {row.name}
            </span>
            <button
              type="button"
              onClick={() => putBack(row.id)}
              disabled={pending}
              className="shrink-0 text-[15px] text-accent"
            >
              Put back
            </button>
          </div>
        ))}
      </div>
      <p className="px-1 pt-2 text-[13px] text-ink-secondary">
        Left out of this period only. They still get paid in every other one.
      </p>
    </section>
  );
}

function Section({
  title,
  rows,
  periodId,
}: {
  title: string;
  rows: PaymentPersonRow[];
  periodId: string;
}) {
  return (
    <section className="px-4">
      <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">{title}</h2>
      <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
        {rows.length === 0 ? (
          <p className="px-4 py-3 text-[15px] text-ink-secondary">Nobody.</p>
        ) : (
          rows.map((row) => <PersonRow key={row.id} row={row} periodId={periodId} />)
        )}
      </div>
    </section>
  );
}

function PersonRow({ row, periodId }: { row: PaymentPersonRow; periodId: string }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const short = row.expectedCents !== null && row.paidCents !== row.expectedCents;

  function remove(id: string) {
    startTransition(async () => {
      try {
        await deletePayment(id);
        router.refresh();
      } catch {
        toast("Couldn't delete that payment.");
      }
    });
  }

  function saveNote() {
    const value = noteRef.current?.value ?? '';
    startTransition(async () => {
      try {
        await setPaymentNote(row.id, value);
        setEditingNote(false);
        router.refresh();
      } catch {
        toast("Couldn't save that note.");
      }
    });
  }

  function leaveOut() {
    startTransition(async () => {
      try {
        await excludeFromPeriod(periodId, row.id);
        router.refresh();
      } catch (error) {
        toast(error instanceof Error ? error.message : "Couldn't leave him out.");
      }
    });
  }

  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[17px]">{row.name}</span>
            <span className="shrink-0 text-[13px] text-ink-tertiary">
              {row.role === 'yeshiva' ? 'Y' : 'W'}
            </span>
          </div>
          <p className="text-[13px] text-ink-secondary">
            {row.expectedCents !== null
              ? `Usually ${formatCents(row.expectedCents)}`
              : 'No usual amount set'}
          </p>
          {/* What he actually turned up to over the period you are paying
              for. The question you would otherwise go and look up in
              Reports, asked at the moment the money is handed over. */}
          {row.attendance.length > 0 ? (
            <p className="text-[13px] text-ink-secondary">
              {row.attendance.map((program, index) => (
                <span key={program.label}>
                  {index > 0 ? ' · ' : null}
                  {program.label}{' '}
                  <span className={program.percent < 50 ? 'text-danger' : 'text-ink'}>
                    {program.percent}%
                  </span>{' '}
                  <span className="text-ink-tertiary">
                    ({program.attended}/{program.expected})
                  </span>
                </span>
              ))}
            </p>
          ) : null}
        </div>

        <div className="shrink-0 text-right">
          <p className="text-[17px] tabular-nums">{formatCents(row.paidCents)}</p>
          {row.payments.length > 0 && short ? (
            <Chip>
              {row.paidCents > (row.expectedCents ?? 0) ? 'over' : 'short'}
            </Chip>
          ) : null}
        </div>

        {/* Only while nothing has been paid him: once money has changed
            hands the row is a record of it, not a list entry to remove.
            Named for a screen reader and on hover, because a bare cross
            next to a man's name does not say which list it takes him off. */}
        {row.payments.length === 0 ? (
          <button
            type="button"
            onClick={leaveOut}
            disabled={pending}
            title="Not this period"
            aria-label={`Leave ${row.name} out of this period`}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-[17px] text-ink-tertiary"
          >
            &#10005;
          </button>
        ) : null}
      </div>

      {row.payments.map((payment) =>
        editing === payment.id ? (
          <PaymentForm
            key={payment.id}
            payment={payment}
            onSubmit={(form) => updatePayment(payment.id, form)}
            onDone={() => setEditing(null)}
          />
        ) : (
          <div key={payment.id} className="mt-2 flex items-baseline gap-2 border-t border-hairline pt-2">
            <span className="text-[15px] tabular-nums">{formatCents(payment.amount_cents)}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-secondary">
              {formatShortDate(payment.date_paid)} · {paymentMethodLabel(payment.method)}
              {payment.note ? ` · ${payment.note}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setEditing(payment.id)}
              className="shrink-0 text-[13px] text-accent"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => remove(payment.id)}
              disabled={pending}
              className="shrink-0 text-[13px] text-danger"
            >
              Delete
            </button>
          </div>
        ),
      )}

      {/* His standing note, next to the button rather than up with his
          name: this is the thing you need in front of you at the moment the
          money is being entered, not while you are reading down the list.
          Editable here too, because this is where you find out it is wrong —
          with his money in front of you, not while sitting on his page. */}
      {editingNote ? (
        <div className="mt-2">
          <textarea
            ref={noteRef}
            rows={2}
            defaultValue={row.note ?? ''}
            autoFocus
            aria-label={`Note when paying ${row.name}`}
            className={inputClasses}
          />
          <p className="mt-1 text-[13px] text-ink-tertiary">
            Empty the box to take the note away.
          </p>
          <div className="mt-1 flex items-center gap-4">
            <button
              type="button"
              onClick={saveNote}
              disabled={pending}
              className="min-h-[2.75rem] text-[15px] text-accent"
            >
              Save note
            </button>
            <button
              type="button"
              onClick={() => setEditingNote(false)}
              className="min-h-[2.75rem] text-[15px] text-ink-secondary"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : row.note ? (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-canvas px-3 py-2">
          <p className="min-w-0 flex-1 text-[13px] whitespace-pre-line text-ink-secondary">
            {row.note}
          </p>
          <button
            type="button"
            onClick={() => setEditingNote(true)}
            title="Edit this note"
            aria-label={`Edit the note for ${row.name}`}
            className="-my-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center text-[15px] text-ink-tertiary"
          >
            &#9998;
          </button>
        </div>
      ) : null}

      {adding ? (
        <PaymentForm
          defaultAmountCents={row.expectedCents}
          defaultMethod={row.usualMethod}
          onSubmit={(form) => recordPayment(periodId, row.id, form)}
          onDone={() => setAdding(false)}
        />
      ) : (
        <div className="mt-2 flex items-center gap-4">
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="min-h-[2.75rem] text-[15px] text-accent"
          >
            {row.payments.length > 0 ? 'Add another payment' : 'Record payment'}
          </button>

          {/* With no note there is no box to hang a pencil on, so it goes at
              the far end of the line — same gesture, out of the way of the
              action you actually came for. A box on every row saying "add a
              note" would be a lot of chrome on a list about money. */}
          {row.note || editingNote ? null : (
            <button
              type="button"
              onClick={() => setEditingNote(true)}
              title="Add a note"
              aria-label={`Add a note for ${row.name}`}
              className="-mr-1 ml-auto flex h-8 w-8 shrink-0 items-center justify-center text-[15px] text-ink-tertiary"
            >
              &#9998;
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PaymentForm({
  payment,
  defaultAmountCents,
  defaultMethod,
  onSubmit,
  onDone,
}: {
  payment?: Payment;
  defaultAmountCents?: number | null;
  defaultMethod?: PaymentMethod | null;
  onSubmit: (form: FormData) => Promise<void>;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState(
    payment
      ? centsToInput(payment.amount_cents)
      : defaultAmountCents != null
        ? centsToInput(defaultAmountCents)
        : '',
  );
  const [datePaid, setDatePaid] = useState(payment?.date_paid ?? today());
  // Editing keeps what was recorded; a new one starts on how he is usually
  // paid, and falls back to a cheque only when nobody has said.
  const [method, setMethod] = useState<PaymentMethod>(
    payment?.method ?? defaultMethod ?? 'check',
  );
  const [note, setNote] = useState(payment?.note ?? '');
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData();
        form.set('amount', amount);
        form.set('date_paid', datePaid);
        form.set('method', method);
        form.set('note', note);
        startTransition(async () => {
          try {
            await onSubmit(form);
            router.refresh();
            onDone();
          } catch (error) {
            toast(error instanceof Error ? error.message : "Couldn't save the payment.");
          }
        });
      }}
      className="mt-2 flex flex-col gap-3 border-t border-hairline pt-3"
    >
      <div className="flex gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-[13px] text-ink-secondary">Amount</span>
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="180"
            required
            autoFocus
            className={inputClasses}
          />
        </label>
        <label className="flex-1">
          <span className="mb-1 block text-[13px] text-ink-secondary">Date paid</span>
          <input
            type="date"
            value={datePaid}
            onChange={(event) => setDatePaid(event.target.value)}
            className={inputClasses}
          />
        </label>
      </div>

      <div>
        <span className="mb-1 block text-[13px] text-ink-secondary">How</span>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setMethod(option.value)}
              aria-pressed={method === option.value}
              className={`min-h-[2.75rem] rounded-xl px-3 text-[15px] ${
                method === option.value
                  ? 'bg-accent text-on-accent'
                  : 'bg-canvas text-ink-secondary'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="mb-1 block text-[13px] text-ink-secondary">Note (optional)</span>
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="For example covers two months"
          className={inputClasses}
        />
      </label>

      <div className="flex gap-2">
        <Button type="submit" variant="filled" disabled={pending}>
          {pending ? 'Saving' : payment ? 'Save changes' : 'Record payment'}
        </Button>
        <Button type="button" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
