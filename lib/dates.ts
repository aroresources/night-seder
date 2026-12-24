/**
 * Calendar dates, always in America/New_York.
 *
 * The night program starts at 8:30 pm Eastern, which is already the next day
 * in UTC. Anything that asks "what is today?" through UTC files attendance
 * under the wrong night. So: `today()` resolves the New York calendar day, and
 * every other helper here treats a date as the opaque string "YYYY-MM-DD" and
 * never round-trips it through a timestamp in the local zone.
 *
 * Arithmetic is done at UTC midnight purely as a calendar, never as an instant.
 */

export const TIME_ZONE = 'America/New_York';

/** A calendar date, "YYYY-MM-DD". */
export type CalendarDate = string;

/** The New York calendar date at the given instant (default: now). */
export function today(now: Date = new Date()): CalendarDate {
  // 'en-CA' formats as YYYY-MM-DD.
  return now.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

/** True for a well-formed, real calendar date. */
export function isCalendarDate(value: unknown): value is CalendarDate {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

/** Calendar date -> a Date pinned to UTC midnight. For arithmetic only. */
function toUtcMidnight(date: CalendarDate): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** UTC-midnight Date -> calendar date. */
function fromUtcMidnight(value: Date): CalendarDate {
  const y = String(value.getUTCFullYear()).padStart(4, '0');
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Shift a calendar date by whole days. Negative goes back. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const value = toUtcMidnight(date);
  value.setUTCDate(value.getUTCDate() + days);
  return fromUtcMidnight(value);
}

/** 0 = Sunday .. 6 = Saturday, matching JS getDay() and Postgres extract(dow). */
export function weekday(date: CalendarDate): number {
  return toUtcMidnight(date).getUTCDay();
}

/** Whole days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  const ms = toUtcMidnight(to).getTime() - toUtcMidnight(from).getTime();
  return Math.round(ms / 86_400_000);
}

/**
 * Every calendar date from `start` to `end` inclusive.
 * Returns [] when `end` is before `start`.
 */
export function datesInRange(start: CalendarDate, end: CalendarDate): CalendarDate[] {
  const out: CalendarDate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** ISO dates sort correctly as strings, so comparison is plain string compare. */
export function isBefore(a: CalendarDate, b: CalendarDate): boolean {
  return a < b;
}

export function isOnOrBefore(a: CalendarDate, b: CalendarDate): boolean {
  return a <= b;
}

/** Is `date` inside [start, end]? A null bound is open-ended. */
export function withinWindow(
  date: CalendarDate,
  start: CalendarDate | null,
  end: CalendarDate | null,
): boolean {
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

/**
 * Did a window — either end open — cover any part of a range?
 *
 * `withinWindow` asks about one day; this asks about a stretch of them, which
 * is the question a payment period asks: was he here for any part of the month
 * being paid for. A man who left on the 3rd was here for two days of it and
 * still belongs on the list.
 */
export function overlapsRange(
  start: CalendarDate | null,
  end: CalendarDate | null,
  from: CalendarDate,
  to: CalendarDate,
): boolean {
  if (start && start > to) return false;
  if (end && end < from) return false;
  return true;
}

export function minDate(a: CalendarDate, b: CalendarDate): CalendarDate {
  return a <= b ? a : b;
}

export function maxDate(a: CalendarDate, b: CalendarDate): CalendarDate {
  return a >= b ? a : b;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function weekdayName(date: CalendarDate): string {
  return WEEKDAY_NAMES[weekday(date)];
}

export function weekdayNameFor(dow: number): string {
  return WEEKDAY_NAMES[dow];
}

/** "Wednesday, September 17" — no year, since the header is about right now. */
export function formatHeaderDate(date: CalendarDate): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(toUtcMidnight(date));
}

/** "Sep 17, 2026" — for lists and logs. */
export function formatShortDate(date: CalendarDate): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toUtcMidnight(date));
}

/**
 * "Sep 12 – Oct 11, 2026" — the two ends of a period, said once.
 *
 * The year appears once when both ends share it, and on both when they don't,
 * so a period running over New Year reads properly. A period of one day is
 * just that day.
 */
export function formatDateRange(start: CalendarDate, end: CalendarDate): string {
  if (start === end) return formatShortDate(start);

  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const from = sameYear
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(toUtcMidnight(start))
    : formatShortDate(start);

  return `${from} – ${formatShortDate(end)}`;
}

/** "Wed, Sep 17" — compact, for dense rows. */
export function formatCompactDate(date: CalendarDate): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(toUtcMidnight(date));
}

/**
 * The Hebrew date for a civil date, e.g. "5 Tishri 5787".
 *
 * A Hebrew day begins at nightfall, so the caller decides which civil day to
 * ask about: Daf runs in the morning and passes the day itself; Night Seder
 * runs after nightfall and passes the *next* civil day.
 */
export function hebrewDate(date: CalendarDate): string {
  return new Intl.DateTimeFormat('en-u-ca-hebrew', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toUtcMidnight(date));
}

/** The Hebrew date to show for a night session: the evening begins the next Hebrew day. */
export function hebrewDateForNight(date: CalendarDate): string {
  return hebrewDate(addDays(date, 1));
}

/**
 * The Hebrew month a civil date falls in, e.g. "Tishri 5787" or "Adar II 5787".
 * Used to name a payment period, since the men are paid by the Jewish month.
 */
export function hebrewMonthYear(date: CalendarDate): string {
  return new Intl.DateTimeFormat('en-u-ca-hebrew', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toUtcMidnight(date));
}

/**
 * Whole years from a birthday to a date, the way a person counts their age:
 * you are 39 until the day your birthday comes round, then 40.
 *
 * Done on the calendar parts rather than by subtracting timestamps, so leap
 * years and daylight saving can't shave a day off and age somebody early.
 * A 29 February birthday turns on 1 March in a common year, which is the
 * ordinary civil convention.
 */
export function ageOn(birthday: CalendarDate, onDate: CalendarDate): number {
  const [birthYear, birthMonth, birthDay] = birthday.split('-').map(Number);
  const [year, month, day] = onDate.split('-').map(Number);

  const hadBirthday = month > birthMonth || (month === birthMonth && day >= birthDay);
  return year - birthYear - (hadBirthday ? 0 : 1);
}

/** "3 days ago", "in 2 days", "today" — for last-contact and follow-up lines. */
export function relativeDays(date: CalendarDate, from: CalendarDate): string {
  const diff = daysBetween(from, date);
  if (diff === 0) return 'today';
  if (diff === -1) return 'yesterday';
  if (diff === 1) return 'tomorrow';
  if (diff < 0) return `${-diff} days ago`;
  return `in ${diff} days`;
}

/** The Sunday that begins the week containing `date`. */
export function startOfWeek(date: CalendarDate): CalendarDate {
  return addDays(date, -weekday(date));
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Does somebody's birthday fall in the same week as `onDate`?
 *
 * The week is Sunday to Shabbos, the week as the shul keeps it, so a cake
 * appears on Sunday morning and stays up all week rather than for the one day
 * — which, on a programme that doesn't run every night, he might well miss.
 *
 * Asked by walking the seven days and comparing month and day, which means a
 * week spanning New Year is handled without any special case: the birthday
 * simply falls on whichever of those dates it falls on. A 29 February
 * birthday counts on 1 March in a common year, the same convention `ageOn`
 * already uses, so a man born on a leap day still gets his week every year.
 */
export function isBirthdayWeek(birthday: CalendarDate, onDate: CalendarDate): boolean {
  const start = startOfWeek(onDate);
  for (let i = 0; i < 7; i++) {
    if (isBirthdayOn(birthday, addDays(start, i))) return true;
  }
  return false;
}

/**
 * Is this the day itself?
 *
 * The cake sits on a man's row all week, which is what makes it useful on a
 * programme that doesn't run every night — but it also means that by Thursday
 * you can't tell whether to say mazel tov today or whether you already missed
 * it. This is the one day.
 *
 * A 29 February birthday falls on 1 March in a common year, the same
 * convention `ageOn` and the week use.
 */
export function isBirthdayOn(birthday: CalendarDate, onDate: CalendarDate): boolean {
  const monthDay = birthday.slice(5);
  const day = onDate.slice(5);
  if (day === monthDay) return true;
  return monthDay === '02-29' && day === '03-01' && !isLeapYear(Number(onDate.slice(0, 4)));
}
