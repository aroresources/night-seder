/**
 * Who belongs on a payment period's list.
 *
 * Kept here rather than in either screen because two screens ask it — the
 * period itself and the list of periods, which shows what each one is
 * expected to come to. They disagreed once, which is how a man who left in
 * the summer went on making December look short.
 */

import { overlapsRange } from './dates.ts';
import type { CalendarDate } from './dates.ts';

export interface PeriodSpan {
  start_date: CalendarDate;
  end_date: CalendarDate;
}

export interface PaidPerson {
  id: string;
  gets_paid: boolean;
  /** The day the paying stopped, or null while it has not. */
  paid_until: CalendarDate | null;
  /** When he joined and, if he has gone, when he left. Either may be open. */
  start_date: CalendarDate | null;
  end_date: CalendarDate | null;
}

/**
 * Was he being paid during this period?
 *
 * Still ticked means yes. Unticked with a date on it means he was paid up to
 * that day, so a period that began on or before it still owes him — a man who
 * stopped on the twentieth was being paid for most of that month and for all
 * of every month before it.
 *
 * Unticked with no date means we never knew, and he stays off every list,
 * which is what the bare tick did on its own.
 */
export function paidDuring(person: PaidPerson, period: PeriodSpan): boolean {
  if (person.gets_paid) return true;
  return person.paid_until !== null && person.paid_until >= period.start_date;
}

/**
 * Was he here for any part of the period, and is he paid at all?
 *
 * A day's overlap is enough: a man who left on the third was here for two
 * days of the month and is still owed for them.
 *
 * `paid` is who actually received money in this period. They are on the list
 * whatever else is true — the arrangement may have ended since, but the money
 * happened, and a total that hides it is wrong.
 *
 * Being left out of this period in particular is a separate question, asked
 * by the screens, because one of them has to show those men rather than drop
 * them.
 */
export function onPeriodList(
  person: PaidPerson,
  period: PeriodSpan,
  paid: ReadonlySet<string>,
): boolean {
  if (paid.has(person.id)) return true;
  return (
    paidDuring(person, period) &&
    overlapsRange(person.start_date, person.end_date, period.start_date, period.end_date)
  );
}
