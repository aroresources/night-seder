import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatDateRange,
  addDays,
  ageOn,
  datesInRange,
  daysBetween,
  formatHeaderDate,
  hebrewDate,
  hebrewDateForNight,
  hebrewMonthYear,
  isBirthdayOn,
  overlapsRange,
  isBirthdayWeek,
  isCalendarDate,
  relativeDays,
  startOfWeek,
  today,
  weekday,
  weekdayName,
  withinWindow,
} from './dates.ts';

test('today: 8:45 pm Eastern is still the same Eastern day', () => {
  // Wednesday 14 January 2026, 8:45 pm Eastern = Thursday 01:45 UTC.
  const during = new Date('2026-01-15T01:45:00Z');
  assert.equal(today(during), '2026-01-14');
  assert.equal(weekdayName(today(during)), 'Wednesday');
});

test('today: naive UTC would have been wrong for that instant', () => {
  const during = new Date('2026-01-15T01:45:00Z');
  assert.equal(during.toISOString().slice(0, 10), '2026-01-15');
  assert.notEqual(today(during), during.toISOString().slice(0, 10));
});

test('today: holds across the daylight saving boundary', () => {
  // 8:45 pm EDT on 17 September 2026 = 00:45 UTC the next day.
  assert.equal(today(new Date('2026-09-18T00:45:00Z')), '2026-09-17');
  // Just before midnight Eastern.
  assert.equal(today(new Date('2026-09-18T03:59:00Z')), '2026-09-17');
  // Just after midnight Eastern.
  assert.equal(today(new Date('2026-09-18T04:01:00Z')), '2026-09-18');
});

test('today: early morning Eastern, for the Daf shiur', () => {
  // 6:15 am Eastern on 17 September 2026 = 10:15 UTC the same day.
  assert.equal(today(new Date('2026-09-17T10:15:00Z')), '2026-09-17');
});

test('addDays crosses months, years and leap days without drifting', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2026-09-17', 0), '2026-09-17');
});

test('addDays is unaffected by the daylight saving change', () => {
  // 8 March 2026 is the spring-forward Sunday in New York.
  assert.equal(addDays('2026-03-07', 1), '2026-03-08');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
});

test('weekday numbering is 0 = Sunday .. 6 = Saturday', () => {
  assert.equal(weekday('2026-09-13'), 0);
  assert.equal(weekday('2026-09-17'), 4);
  assert.equal(weekday('2026-09-18'), 5);
  assert.equal(weekday('2026-09-19'), 6);
});

test('daysBetween is signed and whole', () => {
  assert.equal(daysBetween('2026-09-17', '2026-09-20'), 3);
  assert.equal(daysBetween('2026-09-20', '2026-09-17'), -3);
  assert.equal(daysBetween('2026-09-17', '2026-09-17'), 0);
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
});

test('datesInRange is inclusive, and empty when reversed', () => {
  assert.deepEqual(datesInRange('2026-09-17', '2026-09-20'), [
    '2026-09-17',
    '2026-09-18',
    '2026-09-19',
    '2026-09-20',
  ]);
  assert.deepEqual(datesInRange('2026-09-17', '2026-09-17'), ['2026-09-17']);
  assert.deepEqual(datesInRange('2026-09-20', '2026-09-17'), []);
});

test('withinWindow treats a missing end as open-ended', () => {
  assert.equal(withinWindow('2026-09-17', '2026-09-01', null), true);
  assert.equal(withinWindow('2026-08-31', '2026-09-01', null), false);
  assert.equal(withinWindow('2026-09-17', '2026-09-01', '2026-09-17'), true);
  assert.equal(withinWindow('2026-09-18', '2026-09-01', '2026-09-17'), false);
  assert.equal(withinWindow('2026-09-17', null, null), true);
});

test('isCalendarDate rejects timestamps and impossible dates', () => {
  assert.equal(isCalendarDate('2026-09-17'), true);
  assert.equal(isCalendarDate('2026-09-17T01:45:00Z'), false);
  assert.equal(isCalendarDate('2026-02-30'), false);
  assert.equal(isCalendarDate('2026-13-01'), false);
  assert.equal(isCalendarDate(''), false);
  assert.equal(isCalendarDate(null), false);
});

test('formatting reads the date as written, with no zone shift', () => {
  assert.equal(formatHeaderDate('2026-09-17'), 'Thursday, September 17');
  assert.equal(formatHeaderDate('2026-01-01'), 'Thursday, January 1');
});

test('the Hebrew date for a night is the next civil day', () => {
  const evening = '2026-09-17';
  assert.equal(hebrewDateForNight(evening), hebrewDate(addDays(evening, 1)));
  assert.notEqual(hebrewDateForNight(evening), hebrewDate(evening));
});

test('hebrewMonthYear names the month a payment period covers', () => {
  assert.equal(hebrewMonthYear('2026-09-30'), 'Tishri 5787');
  assert.equal(hebrewMonthYear('2026-10-15'), 'Heshvan 5787');
  assert.equal(hebrewMonthYear('2027-04-02'), 'Adar II 5787', 'a leap year has two Adars');
});

test('hebrewDate produces a Hebrew calendar year, not a civil one', () => {
  const formatted = hebrewDate('2026-09-17');
  assert.match(formatted, /5\d{3}/);
});

test('age turns over on the birthday, not before or after', () => {
  assert.equal(ageOn('1987-06-15', '2026-06-14'), 38, 'the day before');
  assert.equal(ageOn('1987-06-15', '2026-06-15'), 39, 'on the day');
  assert.equal(ageOn('1987-06-15', '2026-06-16'), 39, 'the day after');
});

test('age is right either side of the turn of the year', () => {
  assert.equal(ageOn('1990-12-31', '2026-01-01'), 35);
  assert.equal(ageOn('1990-01-01', '2026-12-31'), 36);
});

test('a leap-day birthday turns on 1 March in a common year', () => {
  assert.equal(ageOn('1988-02-29', '2026-02-28'), 37);
  assert.equal(ageOn('1988-02-29', '2026-03-01'), 38);
  // And on the day itself when the year does have one.
  assert.equal(ageOn('1988-02-29', '2028-02-29'), 40);
});

test('age handles a birthday today and one not yet reached', () => {
  assert.equal(ageOn('2026-10-12', '2026-10-12'), 0, 'born today');
  assert.equal(ageOn('2027-01-01', '2026-10-12'), -1, 'a date in the future is not an age');
});

test('relativeDays reads from a fixed today', () => {
  assert.equal(relativeDays('2026-09-17', '2026-09-17'), 'today');
  assert.equal(relativeDays('2026-09-16', '2026-09-17'), 'yesterday');
  assert.equal(relativeDays('2026-09-18', '2026-09-17'), 'tomorrow');
  assert.equal(relativeDays('2026-09-10', '2026-09-17'), '7 days ago');
  assert.equal(relativeDays('2026-09-24', '2026-09-17'), 'in 7 days');
});

test('a date range says the year once when both ends share it', () => {
  assert.equal(formatDateRange('2026-09-12', '2026-10-11'), 'Sep 12 – Oct 11, 2026');
});

test('a date range that crosses New Year says both years', () => {
  assert.equal(formatDateRange('2026-12-10', '2027-01-08'), 'Dec 10, 2026 – Jan 8, 2027');
});

test('a period of one day is just that day', () => {
  assert.equal(formatDateRange('2026-10-05', '2026-10-05'), 'Oct 5, 2026');
});

test('a week starts on Sunday and a Sunday is its own start', () => {
  // Sunday 13 December 2026 through Shabbos the 19th.
  assert.equal(startOfWeek('2026-12-13'), '2026-12-13');
  assert.equal(startOfWeek('2026-12-16'), '2026-12-13');
  assert.equal(startOfWeek('2026-12-19'), '2026-12-13');
  assert.equal(startOfWeek('2026-12-20'), '2026-12-20', 'the next week, not the same one');
});

test('the cake shows all week, from Sunday to Shabbos', () => {
  // Wednesday 16 December 2026 is the birthday.
  for (const day of datesInRange('2026-12-13', '2026-12-19')) {
    assert.equal(isBirthdayWeek('1994-12-16', day), true, day);
  }
  assert.equal(isBirthdayWeek('1994-12-16', '2026-12-12'), false, 'the Shabbos before');
  assert.equal(isBirthdayWeek('1994-12-16', '2026-12-20'), false, 'the Sunday after');
});

test('the year a man was born makes no difference, only the day', () => {
  assert.equal(isBirthdayWeek('1987-03-19', '2027-03-15'), true);
  assert.equal(isBirthdayWeek('2004-03-19', '2027-03-15'), true);
});

test('a birthday week that straddles New Year counts on both sides', () => {
  // Sunday 27 December 2026 to Shabbos 2 January 2027.
  assert.equal(isBirthdayWeek('1990-12-31', '2026-12-28'), true, 'before the turn');
  assert.equal(isBirthdayWeek('1990-12-31', '2027-01-02'), true, 'after it');
  assert.equal(isBirthdayWeek('1991-01-02', '2026-12-28'), true, 'the other way round');
});

test('a leap-day birthday gets a week every year', () => {
  // 2027 is a common year: 1 March is the Monday of that week.
  assert.equal(isBirthdayWeek('1988-02-29', '2027-02-28'), true);
  assert.equal(isBirthdayWeek('1988-02-29', '2027-03-06'), true, 'still that week');
  assert.equal(isBirthdayWeek('1988-02-29', '2027-03-07'), false, 'the week after');
  // 2028 is a leap year, so the 29th is there to match on its own.
  assert.equal(isBirthdayWeek('1988-02-29', '2028-02-29'), true);
  // And 1 March in a leap year must not pull in a second week.
  assert.equal(isBirthdayWeek('1988-02-29', '2028-03-05'), false);
});

test('somebody born on 1 March is not given the leap-day week', () => {
  assert.equal(isBirthdayWeek('1990-03-01', '2027-03-01'), true);
  assert.equal(isBirthdayWeek('1990-03-01', '2027-02-21'), false);
});

test('the day itself is the birthday, and the rest of its week is not', () => {
  // 16 December 2026 is a Wednesday; its week runs Sunday 13th to Shabbos 19th.
  assert.equal(isBirthdayOn('1994-12-16', '2026-12-16'), true, 'the day');
  assert.equal(isBirthdayOn('1994-12-16', '2026-12-15'), false, 'the day before');
  assert.equal(isBirthdayOn('1994-12-16', '2026-12-17'), false, 'the day after');
  // The cake is still up on all three, which is the difference.
  assert.equal(isBirthdayWeek('1994-12-16', '2026-12-17'), true);
});

test('the year he was born makes no difference to whether today is the day', () => {
  assert.equal(isBirthdayOn('1952-07-04', '2027-07-04'), true);
  assert.equal(isBirthdayOn('2009-07-04', '2027-07-04'), true);
});

test('a leap-day birthday falls on 1 March in a common year, and on the day itself in a leap year', () => {
  assert.equal(isBirthdayOn('1988-02-29', '2027-03-01'), true, 'common year');
  assert.equal(isBirthdayOn('1988-02-29', '2027-02-28'), false, 'not the 28th');
  assert.equal(isBirthdayOn('1988-02-29', '2028-02-29'), true, 'leap year');
  assert.equal(isBirthdayOn('1988-02-29', '2028-03-01'), false, 'not twice in a leap year');
});

test('1 March is nobody else’s birthday by accident', () => {
  assert.equal(isBirthdayOn('1990-03-01', '2027-03-01'), true);
  assert.equal(isBirthdayOn('1990-03-02', '2027-03-01'), false);
});

// Who belongs on a payment period's list: was he here for any part of it.
const PERIOD = { from: '2026-12-01', to: '2026-12-31' } as const;

function covers(start: string | null, end: string | null): boolean {
  return overlapsRange(start, end, PERIOD.from, PERIOD.to);
}

test('a man here the whole month is on the list', () => {
  assert.equal(covers('2020-01-01', null), true);
});

test('one day inside the period is enough, at either end', () => {
  assert.equal(covers('2020-01-01', '2026-12-01'), true, 'left on the first');
  assert.equal(covers('2026-12-31', null), true, 'joined on the last');
});

test('a man who left before it started is not on the list', () => {
  assert.equal(covers('2020-01-01', '2026-11-30'), false);
});

test('a man who joined after it ended is not on the list', () => {
  assert.equal(covers('2027-01-01', null), false);
});

test('a window entirely inside the period counts', () => {
  assert.equal(covers('2026-12-10', '2026-12-12'), true);
});

test('an open window on either side still counts', () => {
  assert.equal(covers(null, null), true, 'nothing recorded either end');
  assert.equal(covers(null, '2026-12-05'), true, 'left during it');
  assert.equal(covers(null, '2026-11-05'), false, 'left before it');
});

test('a one-day period is treated no differently', () => {
  assert.equal(overlapsRange('2026-12-17', null, '2026-12-17', '2026-12-17'), true);
  assert.equal(overlapsRange('2026-12-18', null, '2026-12-17', '2026-12-17'), false);
});
