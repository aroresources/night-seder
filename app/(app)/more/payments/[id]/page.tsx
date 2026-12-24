import Link from 'next/link';
import { notFound } from 'next/navigation';

import { deletePaymentPeriod, updatePaymentPeriod } from '@/app/actions/payments';
import { PaymentBoard, type PaymentPersonRow } from '@/components/payment-board';
import { Button, Group, ScreenHeader, inputClasses } from '@/components/ui';
import {
  attendanceByPerson,
  heldDatesInRange,
  personStats,
  type AttendanceRow,
} from '@/lib/attendance';
import { formatDateRange, overlapsRange } from '@/lib/dates';
import { formatCents } from '@/lib/money';
import {
  getAllAttendance,
  getPaymentExclusions,
  getPaymentPeriod,
  getPayments,
  getPeople,
} from '@/lib/queries';
import { MORNING_PROGRAMS } from '@/lib/types';
import type { Person } from '@/lib/types';

/**
 * The programmes a percentage means anything for.
 *
 * Misc is deliberately left out: nothing is scheduled for it, so there is no
 * denominator, and "100%" for a man who came once would read as a good month.
 */
const SCHEDULED = [
  { label: 'Night', table: 'night_attendance' as const, flag: 'in_night_seder' as const },
  ...MORNING_PROGRAMS.filter((program) => program.daysOffTable !== null).map((program) => ({
    label: program.label,
    table: program.table,
    flag: program.flag,
  })),
];

export default async function PaymentPeriodPage(props: PageProps<'/more/payments/[id]'>) {
  const { id } = await props.params;

  const [period, payments, people, exclusions] = await Promise.all([
    getPaymentPeriod(id),
    getPayments(id),
    getPeople(),
    getPaymentExclusions(id),
  ]);
  if (!period) notFound();

  // Only the sessions actually held inside the period being paid for, which
  // is the same denominator Reports uses: a night nobody recorded is a
  // mistake to fix, not a night everybody missed.
  const attendancePer = await Promise.all(
    SCHEDULED.map((program) =>
      getAllAttendance(program.table, { start: period.start_date, end: period.end_date }),
    ),
  );
  const programs = SCHEDULED.map((program, index) => {
    const rows = attendancePer[index] as AttendanceRow[];
    return {
      ...program,
      held: heldDatesInRange(rows, period.start_date, period.end_date),
      byPerson: attendanceByPerson(rows),
    };
  });

  const paidIds = new Set(payments.map((payment) => payment.person_id));
  const leftOut = new Set(exclusions.map((exclusion) => exclusion.person_id));

  /**
   * Whether this man belongs on this period's list at all.
   *
   * Anyone who gets paid and was here for any part of it — a man who left on
   * the third was here for two days of it and is still owed for them, while a
   * man who left in the summer has no business on December's list making the
   * total look short.
   *
   * Being paid in this period always counts, even if the arrangement has
   * since ended: the money happened, and a total that hides it is wrong.
   */
  const onTheList = (person: Person) =>
    paidIds.has(person.id) ||
    (person.gets_paid &&
      overlapsRange(person.start_date, person.end_date, period.start_date, period.end_date));

  const toRow = (person: Person): PaymentPersonRow => {
      const theirs = payments
        .filter((payment) => payment.person_id === person.id)
        .sort((a, b) => (a.date_paid < b.date_paid ? 1 : a.date_paid > b.date_paid ? -1 : 0));
      const attendance = programs
        .filter((program) => person[program.flag])
        .map((program) => {
          const stats = personStats(person, program.held, program.byPerson.get(person.id));
          return {
            label: program.label,
            percent: stats.percent,
            attended: stats.attended,
            expected: stats.expected,
          };
        })
        // Nothing was held, so there is nothing to judge him on.
        .filter((program) => program.expected > 0);

      return {
        id: person.id,
        name: person.name,
        role: person.role,
        attendance,
        expectedCents: person.monthly_amount_cents,
        usualMethod: person.usual_payment_method,
        paidCents: theirs.reduce((sum, payment) => sum + payment.amount_cents, 0),
        payments: theirs,
      };
  };

  const rows: PaymentPersonRow[] = people
    .filter((person) => onTheList(person) && !leftOut.has(person.id))
    .map(toRow);

  // Shown whether or not he would otherwise be on the list, so that leaving
  // him out is always something you can see and undo.
  const excluded: PaymentPersonRow[] = people
    .filter((person) => leftOut.has(person.id))
    .map(toRow);

  const totalPaid = rows.reduce((sum, row) => sum + row.paidCents, 0);
  const totalExpected = rows.reduce((sum, row) => sum + (row.expectedCents ?? 0), 0);

  return (
    <>
      <ScreenHeader
        title={period.name}
        subtitle={`${formatCents(totalPaid)} of ${formatCents(totalExpected)} · ${formatDateRange(period.start_date, period.end_date)}`}
        action={
          <Link href="/more/payments" className="text-[17px] text-accent">
            Payments
          </Link>
        }
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <PaymentBoard periodId={id} rows={rows} excluded={excluded} />

        <section className="px-4">
          <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">
            This period
          </h2>
          <form
            action={updatePaymentPeriod.bind(null, id)}
            className="flex flex-col gap-3 rounded-xl bg-surface p-4"
          >
            <label className="block">
              <span className="mb-1 block text-[13px] text-ink-secondary">Name</span>
              <input name="name" defaultValue={period.name} required className={inputClasses} />
            </label>
            <div className="flex gap-3">
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-[13px] text-ink-secondary">Starts</span>
                <input
                  type="date"
                  name="start_date"
                  defaultValue={period.start_date}
                  required
                  className={inputClasses}
                />
              </label>
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-[13px] text-ink-secondary">Ends</span>
                <input
                  type="date"
                  name="end_date"
                  defaultValue={period.end_date}
                  required
                  className={inputClasses}
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-[13px] text-ink-secondary">Note (optional)</span>
              <input name="note" defaultValue={period.note ?? ''} className={inputClasses} />
            </label>
            <div>
              <Button type="submit" variant="filled">
                Save
              </Button>
            </div>
          </form>
        </section>

        <Group
          title="Danger"
          footer={
            payments.length > 0
              ? `Deleting this period also deletes its ${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}.`
              : undefined
          }
        >
          <form action={deletePaymentPeriod.bind(null, id)}>
            <button
              type="submit"
              className="flex min-h-[2.75rem] w-full items-center px-4 py-2.5 text-left text-[17px] text-danger active:bg-surface-pressed"
            >
              Delete this period
            </button>
          </form>
        </Group>
      </div>
    </>
  );
}
