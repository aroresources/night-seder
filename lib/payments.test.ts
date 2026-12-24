import test from 'node:test';
import assert from 'node:assert/strict';

import { onPeriodList } from './payments.ts';
import type { PaidPerson } from './payments.ts';

const DECEMBER = { start_date: '2026-12-01', end_date: '2026-12-31' } as const;
const NOBODY_PAID = new Set<string>();

function man(over: Partial<PaidPerson> = {}): PaidPerson {
  return {
    id: 'p1',
    gets_paid: true,
    paid_until: null,
    start_date: '2020-01-01',
    end_date: null,
    ...over,
  };
}

test('a man who gets paid and is still here is on the list', () => {
  assert.equal(onPeriodList(man(), DECEMBER, NOBODY_PAID), true);
});

test('a man who is not paid at all is not on it', () => {
  assert.equal(onPeriodList(man({ gets_paid: false }), DECEMBER, NOBODY_PAID), false);
});

test('a man who left before the period started is not on it', () => {
  assert.equal(onPeriodList(man({ end_date: '2026-09-30' }), DECEMBER, NOBODY_PAID), false);
});

test('a man who left during it is still owed for the days he was here', () => {
  assert.equal(onPeriodList(man({ end_date: '2026-12-03' }), DECEMBER, NOBODY_PAID), true);
});

test('one day is enough, at either end of the period', () => {
  assert.equal(onPeriodList(man({ end_date: '2026-12-01' }), DECEMBER, NOBODY_PAID), true);
  assert.equal(onPeriodList(man({ start_date: '2026-12-31' }), DECEMBER, NOBODY_PAID), true);
});

test('a man who joined after it ended is not on an earlier period', () => {
  assert.equal(onPeriodList(man({ start_date: '2027-01-02' }), DECEMBER, NOBODY_PAID), false);
});

test('a man actually paid in the period is on it however the rest reads', () => {
  // The arrangement ended in September and the tick came off. The money
  // still left the account in December, and a total that hides it is wrong.
  const gone = man({ gets_paid: false, end_date: '2026-09-30' });
  assert.equal(onPeriodList(gone, DECEMBER, new Set(['p1'])), true);
});

test('somebody else being paid does not put him on the list', () => {
  assert.equal(
    onPeriodList(man({ gets_paid: false }), DECEMBER, new Set(['someone-else'])),
    false,
  );
});

test('a man with no dates recorded either end is on it', () => {
  assert.equal(
    onPeriodList(man({ start_date: null, end_date: null }), DECEMBER, NOBODY_PAID),
    true,
  );
});

// Once the tick comes off, the date decides which months still list him.
const NOVEMBER = { start_date: '2026-11-01', end_date: '2026-11-30' } as const;

test('unticked with a date still appears on the months he was paid for', () => {
  const stopped = man({ gets_paid: false, paid_until: '2026-11-20' });
  assert.equal(onPeriodList(stopped, NOVEMBER, NOBODY_PAID), true, 'the month he stopped in');
  assert.equal(onPeriodList(stopped, DECEMBER, NOBODY_PAID), false, 'the month after');
});

test('a period starting the very day he stopped still lists him', () => {
  const stopped = man({ gets_paid: false, paid_until: '2026-12-01' });
  assert.equal(onPeriodList(stopped, DECEMBER, NOBODY_PAID), true);
});

test('a period starting the day after he stopped does not', () => {
  const stopped = man({ gets_paid: false, paid_until: '2026-11-30' });
  assert.equal(onPeriodList(stopped, DECEMBER, NOBODY_PAID), false);
});

test('unticked with no date stays off every month, as the bare tick did', () => {
  const unknown = man({ gets_paid: false, paid_until: null });
  assert.equal(onPeriodList(unknown, NOVEMBER, NOBODY_PAID), false);
  assert.equal(onPeriodList(unknown, DECEMBER, NOBODY_PAID), false);
});

test('the date does not override when he was actually here', () => {
  // Paid until December but he left the chabura in October: the two are
  // separate facts, and both have to hold.
  const gone = man({ gets_paid: false, paid_until: '2026-12-20', end_date: '2026-10-15' });
  assert.equal(onPeriodList(gone, DECEMBER, NOBODY_PAID), false);
  assert.equal(onPeriodList(gone, NOVEMBER, NOBODY_PAID), false);
});

test('still ticked ignores any date left on the record', () => {
  const current = man({ gets_paid: true, paid_until: '2020-05-01' });
  assert.equal(onPeriodList(current, DECEMBER, NOBODY_PAID), true);
});
