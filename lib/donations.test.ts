import test from 'node:test';
import assert from 'node:assert/strict';

import {
  campaignLabel,
  givingYears,
  matches,
  resolveDonor,
  resolveDonors,
  searchDonors,
  summarise,
  yearRange,
} from './donations.ts';
import type { DonorDetails } from './donations.ts';
import type { Campaign, Donation, DonationMethod, Donor, Person } from './types.ts';

function gift(
  over: Partial<Donation> & Pick<Donation, 'amount_cents'>,
): Donation {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    created_at: '2026-01-01T00:00:00Z',
    donor_id: 'donor-1',
    campaign_id: null,
    date: '2026-06-01',
    method: 'zelle' as DonationMethod,
    reference: null,
    notes: null,
    ...over,
  };
}

const NAMES = new Map([
  ['donor-1', 'Shmuel Kaufman'],
  ['donor-2', 'Fidelity Charitable'],
]);

test('a campaign with a year says the year, one without does not', () => {
  const dinner: Campaign = {
    id: 'c1', created_at: '', name: 'Dinner', year: 2026, active: true, notes: null,
  };
  assert.equal(campaignLabel(dinner), 'Dinner 2026');
  assert.equal(campaignLabel({ ...dinner, year: null }), 'Dinner');
});

test('an empty set totals nothing rather than failing', () => {
  const totals = summarise([]);
  assert.equal(totals.cents, 0);
  assert.equal(totals.count, 0);
  assert.equal(totals.donors, 0);
  assert.deepEqual(totals.byMethod, []);
});

test('totals are whole cents and count the gifts, not the donors', () => {
  const totals = summarise([
    gift({ amount_cents: 18000, donor_id: 'donor-1' }),
    gift({ amount_cents: 2550, donor_id: 'donor-1' }),
    gift({ amount_cents: 100000, donor_id: 'donor-2' }),
  ]);
  assert.equal(totals.cents, 120550);
  assert.equal(totals.count, 3, 'three gifts');
  assert.equal(totals.donors, 2, 'from two people');
});

test('a cent is never lost to floating point', () => {
  // 0.1 + 0.2 in dollars is the classic one. In cents it cannot happen.
  const totals = summarise([gift({ amount_cents: 10 }), gift({ amount_cents: 20 })]);
  assert.equal(totals.cents, 30);
});

test('the breakdowns come back biggest first', () => {
  const totals = summarise([
    gift({ amount_cents: 5000, method: 'zelle' }),
    gift({ amount_cents: 90000, method: 'daf' }),
    gift({ amount_cents: 1000, method: 'zelle' }),
  ]);
  assert.deepEqual(totals.byMethod, [
    { method: 'daf', cents: 90000, count: 1 },
    { method: 'zelle', cents: 6000, count: 2 },
  ]);
});

test('gifts given to nothing in particular group under general', () => {
  const totals = summarise([
    gift({ amount_cents: 1000, campaign_id: null }),
    gift({ amount_cents: 2000, campaign_id: null }),
    gift({ amount_cents: 500, campaign_id: 'dinner' }),
  ]);
  assert.deepEqual(totals.byCampaign, [
    { campaignId: null, cents: 3000, count: 2 },
    { campaignId: 'dinner', cents: 500, count: 1 },
  ]);
});

test('no filters lets everything through', () => {
  assert.equal(matches(gift({ amount_cents: 100 }), {}, NAMES), true);
});

test('a date range includes both of its ends', () => {
  const g = gift({ amount_cents: 100, date: '2026-06-01' });
  assert.equal(matches(g, { from: '2026-06-01', to: '2026-06-01' }, NAMES), true);
  assert.equal(matches(g, { from: '2026-06-02' }, NAMES), false);
  assert.equal(matches(g, { to: '2026-05-31' }, NAMES), false);
});

test('an open end means no bound, not an empty range', () => {
  const g = gift({ amount_cents: 100, date: '2026-06-01' });
  assert.equal(matches(g, { from: '', to: '' }, NAMES), true);
  assert.equal(matches(g, { from: '2026-01-01', to: '' }, NAMES), true);
});

test('general is a choice, and it is not the same as no choice', () => {
  const general = gift({ amount_cents: 100, campaign_id: null });
  const dinner = gift({ amount_cents: 100, campaign_id: 'dinner' });

  assert.equal(matches(general, { campaign: 'general' }, NAMES), true);
  assert.equal(matches(dinner, { campaign: 'general' }, NAMES), false);
  // No campaign filter at all still passes both.
  assert.equal(matches(general, { campaign: '' }, NAMES), true);
  assert.equal(matches(dinner, { campaign: '' }, NAMES), true);
});

test('the search box asks about the donor, not the gift', () => {
  const his = gift({ amount_cents: 100, donor_id: 'donor-1' });
  assert.equal(matches(his, { search: 'kaufman' }, NAMES), true, 'case does not matter');
  assert.equal(matches(his, { search: 'Shmuel' }, NAMES), true);
  assert.equal(matches(his, { search: 'fidelity' }, NAMES), false);
  assert.equal(matches(his, { search: '   ' }, NAMES), true, 'spaces are not a search');
});

test('a donor the map has never heard of simply does not match', () => {
  const orphan = gift({ amount_cents: 100, donor_id: 'nobody' });
  assert.equal(matches(orphan, { search: 'kaufman' }, NAMES), false);
  assert.equal(matches(orphan, {}, NAMES), true, 'but it is still a donation');
});

test('filters stack', () => {
  const g = gift({ amount_cents: 100, date: '2026-06-01', method: 'daf', campaign_id: 'dinner' });
  assert.equal(matches(g, { method: 'daf', campaign: 'dinner', from: '2026-01-01' }, NAMES), true);
  assert.equal(matches(g, { method: 'daf', campaign: 'general' }, NAMES), false);
});

test('a year runs from 1 January to 31 December', () => {
  assert.deepEqual(yearRange(2026), { from: '2026-01-01', to: '2026-12-31' });
});

function donorRow(over: Partial<Donor> & Pick<Donor, 'last_name'>): Donor {
  const first = over.first_name ?? null;
  const base: Donor = {
    id: 'd1',
    created_at: '2026-12-09T00:00:00Z',
    person_id: null,
    first_name: first,
    last_name: over.last_name,
    // Generated in the database, so it is derived here too rather than
    // passed in: a test could otherwise set a name the columns contradict.
    name: [first, over.last_name].filter(Boolean).join(' '),
    email: null,
    phone: null,
    address: null,
    notes: null,
    active: true,
  };
  return { ...base, ...over, name: base.name };
}

function personRow(over: Partial<Person> & Pick<Person, 'id' | 'name'>): Person {
  return { ...(over as Person) };
}

test('an unlinked donor is shown exactly as he was typed', () => {
  const donor = donorRow({ first_name: 'Shmuel', last_name: 'Kaufman', phone: '555-0100' });
  const shown = resolveDonor(donor, null);
  assert.equal(shown.name, 'Shmuel Kaufman');
  assert.equal(shown.phone, '555-0100');
  assert.equal(shown.fromPerson, false);
  assert.equal(shown.personId, null);
});

test('a linked donor takes his name and phone from the man, not from his own row', () => {
  // The stale ones are what the donor row was seeded with months ago.
  const donor = donorRow({
    id: 'd2', person_id: 'p1', first_name: 'Moshe', last_name: 'Nussbam',
    phone: '555-OLD', email: 'old@example.com',
  });
  const person = personRow({
    id: 'p1', name: 'Moshe Nussbaum', phone: '555-NEW', email: 'new@example.com',
  });
  const shown = resolveDonor(donor, person);
  assert.equal(shown.name, 'Moshe Nussbaum', 'the spelling corrected on his person page wins');
  assert.equal(shown.phone, '555-NEW');
  assert.equal(shown.email, 'new@example.com');
  assert.equal(shown.fromPerson, true);
  assert.equal(shown.personId, 'p1');
});

test('contact details fall back one field at a time, not all or nothing', () => {
  // A posting address a receipt needs can live on the donor row alone: the
  // attendance record has never had one for him.
  const donor = donorRow({
    id: 'd3', person_id: 'p2', first_name: 'Yosef', last_name: 'Rubinfeld',
    address: '12 Maple Ave', phone: '555-OLD',
  });
  const person = personRow({ id: 'p2', name: 'Yosef Rubinfeld', phone: '555-NEW', address: null });
  const shown = resolveDonor(donor, person);
  assert.equal(shown.phone, '555-NEW', 'the man has one, so his wins');
  assert.equal(shown.address, '12 Maple Ave', 'the man has none, so the donor row still answers');
});

test('a donor whose man has been deleted still knows whose the giving was', () => {
  // person_id goes null on delete; the name written onto the row is the
  // fallback, and it is the whole reason that row carries a name at all.
  const donor = donorRow({ id: 'd4', first_name: 'Chaim', last_name: 'Weiss', person_id: null });
  const shown = resolveDonor(donor, null);
  assert.equal(shown.name, 'Chaim Weiss');
  assert.equal(shown.fromPerson, false);
});

test('donors are ordered by the name shown, not the name stored', () => {
  // Linked under a surname that sorts differently from the one on his donor
  // row: the list has to follow what it displays, or it looks unsorted.
  const donors = [
    donorRow({ id: 'd5', first_name: 'Shmuel', last_name: 'Zlotnick' }),
    donorRow({ id: 'd6', person_id: 'p3', first_name: 'Eli', last_name: 'Zzz' }),
    donorRow({ id: 'd7', first_name: 'Dovid', last_name: 'Mizrahi' }),
  ];
  const people = [personRow({ id: 'p3', name: 'Eli Abramson' })];
  const order = resolveDonors(donors, people).map((donor) => donor.name);
  assert.deepEqual(order, ['Eli Abramson', 'Dovid Mizrahi', 'Shmuel Zlotnick']);
});

test('a link pointing at nobody degrades to the donor row rather than throwing', () => {
  const donors = [donorRow({ id: 'd8', person_id: 'gone', first_name: 'Tuli', last_name: 'Fine' })];
  const shown = resolveDonors(donors, []);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].name, 'Tuli Fine');
  assert.equal(shown[0].fromPerson, false);
});

test('a title after the surname does not drag him to the top of the list', () => {
  // Yossi Teichman (VP) is a real row. Recovering the surname from the
  // display name makes it "(VP)", which sorts before every letter, and he
  // appeared above Abishour. The parts are carried instead.
  const donors = [
    donorRow({ id: 'd9', person_id: 'p4', first_name: 'Yossi', last_name: 'Teichman' }),
    donorRow({ id: 'd10', first_name: 'Avraham', last_name: 'Abishour' }),
  ];
  const people = [
    personRow({
      id: 'p4', name: 'Yossi Teichman (VP)',
      first_name: 'Yossi', middle_name: null, last_name: 'Teichman (VP)',
    } as Partial<Person> & Pick<Person, 'id' | 'name'>),
  ];
  const order = resolveDonors(donors, people).map((donor) => donor.name);
  assert.deepEqual(order, ['Avraham Abishour', 'Yossi Teichman (VP)']);
});

test('the year chips cover every year something was given in, not just the last two', () => {
  // A fund's grant dated ahead of the cheque is the ordinary case here, and
  // counting back from today leaves it in the list with no chip that reaches it.
  const years = givingYears(
    [gift({ amount_cents: 100, date: '2027-01-05' }), gift({ amount_cents: 100, date: '2024-03-02' })],
    2026,
  );
  assert.deepEqual(years, [2027, 2026, 2024]);
});

test('with nothing recorded the chips are just this year', () => {
  assert.deepEqual(givingYears([], 2027), [2027]);
});

test('a year with several gifts gets one chip, not several', () => {
  const years = givingYears(
    [
      gift({ amount_cents: 100, date: '2026-01-01' }),
      gift({ amount_cents: 100, date: '2026-06-01' }),
      gift({ amount_cents: 100, date: '2026-12-31' }),
    ],
    2026,
  );
  assert.deepEqual(years, [2026]);
});

/** A resolved donor, for the picker's search. Only the searched fields matter. */
function details(name: string, email: string | null = null): DonorDetails {
  const words = name.split(' ');
  return {
    id: name,
    name,
    first_name: words.length > 1 ? words[0] : null,
    middle_name: null,
    last_name: words[words.length - 1],
    email,
    phone: null,
    address: null,
    notes: null,
    active: true,
    personId: null,
    fromPerson: false,
  };
}

const PICKER = [
  details('Avraham Abishour'),
  details('Eli “Raintree” Weiss'),
  details('Fidelity Charitable', 'grants@fidelitycharitable.org'),
  details('Shmuel Kaufman', 'shmuel@example.com'),
  details('Shmuel Rosenberg'),
  details('Yossi Teichman (VP)'),
];

function found(query: string): string[] {
  return searchDonors(PICKER, query).map((donor) => donor.name);
}

test('an empty query offers everybody, in the order they came in', () => {
  assert.deepEqual(found(''), PICKER.map((donor) => donor.name));
  assert.deepEqual(found('   '), PICKER.map((donor) => donor.name));
});

test('typing the start of a surname finds him', () => {
  assert.deepEqual(found('kauf'), ['Shmuel Kaufman']);
});

test('two words match in either order', () => {
  assert.deepEqual(found('shmuel rosen'), ['Shmuel Rosenberg']);
  assert.deepEqual(found('rosen shmuel'), ['Shmuel Rosenberg']);
});

test('a given name shared by two men offers both', () => {
  assert.deepEqual(found('shmuel'), ['Shmuel Kaufman', 'Shmuel Rosenberg']);
});

test('names that begin with what was typed come before names that merely contain it', () => {
  // "man" begins Teichman's second syllable and nothing else's word, so
  // Kaufman and Teichman both match and neither starts — order is kept.
  // "tei" starts a word only in Teichman.
  assert.deepEqual(found('tei'), ['Yossi Teichman (VP)']);
  assert.deepEqual(found('man'), ['Shmuel Kaufman', 'Yossi Teichman (VP)']);
});

test('a nickname in curly quotes is searchable, and so is the name around it', () => {
  assert.deepEqual(found('raintree'), ['Eli “Raintree” Weiss']);
  assert.deepEqual(found('eli weiss'), ['Eli “Raintree” Weiss']);
});

test('a title in brackets does not stop the surname being found', () => {
  assert.deepEqual(found('teichman'), ['Yossi Teichman (VP)']);
  assert.deepEqual(found('vp'), ['Yossi Teichman (VP)']);
});

test('a fund is found by the address its grant letter came from', () => {
  assert.deepEqual(found('fidelitycharitable.org'), ['Fidelity Charitable']);
  assert.deepEqual(found('grants@'), ['Fidelity Charitable']);
});

test('nothing matching gives nothing, rather than everybody', () => {
  assert.deepEqual(found('zzz'), []);
});

test('case and extra spaces make no difference', () => {
  assert.deepEqual(found('  SHMUEL   KAUF '), ['Shmuel Kaufman']);
});
