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
