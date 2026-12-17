import test from 'node:test';
import assert from 'node:assert/strict';

import { candidatesFor, matchRoster, rosterLines } from './roster.ts';
import type { Candidate } from './roster.ts';

/** Real shapes off the lists: two Rubinfelds, a nickname, a title, a near-miss surname. */
const MEN: Candidate[] = [
  { id: 'abishour', name: 'Avraham Abishour' },
  { id: 'bloch', name: 'Tzvi Bloch' },
  { id: 'weiss', name: 'Eli “Raintree” Weiss' },
  { id: 'chaim-weiss', name: 'Chaim Weiss' },
  { id: 'weissman', name: 'Chaim Weissman' },
  { id: 'schwed', name: 'Dovi Schwed' },
  { id: 'teichman', name: 'Yossi Teichman (VP)' },
  { id: 'tzviki', name: 'Tzviki Rubinfeld' },
  { id: 'yosef', name: 'Yosef Rubinfeld' },
];

function ids(text: string): string[] {
  return matchRoster(text, MEN).matched.map((hit) => hit.person.id);
}

test('a plain list of full names matches every one of them', () => {
  assert.deepEqual(ids('Yosef Rubinfeld\nDovi Schwed\nAvraham Abishour'), [
    'yosef',
    'schwed',
    'abishour',
  ]);
});

test('numbering, bullets and blank lines are stripped off', () => {
  assert.deepEqual(rosterLines('1. Yosef Rubinfeld\n\n- Dovi Schwed\n  • Tzvi Bloch  \n'), [
    'Yosef Rubinfeld',
    'Dovi Schwed',
    'Tzvi Bloch',
  ]);
});

test('a surname shared by two men is a question, not a guess', () => {
  const roster = matchRoster('Rubinfeld', MEN);
  assert.deepEqual(roster.matched, []);
  assert.equal(roster.ambiguous.length, 1);
  assert.deepEqual(
    roster.ambiguous[0].options.map((person) => person.id).sort(),
    ['tzviki', 'yosef'],
  );
});

test('a name nobody has comes back as typed rather than being dropped', () => {
  const roster = matchRoster('Shloimy Katz', MEN);
  assert.deepEqual(roster.unmatched, ['Shloimy Katz']);
  assert.deepEqual(roster.matched, []);
});

test('a nickname in the middle does not stop the name being matched', () => {
  assert.deepEqual(ids('Eli Weiss'), ['weiss']);
  assert.deepEqual(ids('Eli “Raintree” Weiss'), ['weiss']);
});

test('surname first, with a comma, is still one man', () => {
  assert.deepEqual(ids('Rubinfeld, Yosef'), ['yosef']);
});

test('a title after the surname does not stop him matching', () => {
  assert.deepEqual(ids('Yossi Teichman'), ['teichman']);
});

test('an exact name wins over a longer one that merely starts the same', () => {
  // Without this, "Chaim Weiss" would be a question because Weissman fits too.
  assert.deepEqual(ids('Chaim Weiss'), ['chaim-weiss']);
  assert.deepEqual(ids('Chaim Weissman'), ['weissman']);
});

test('a first name on its own that fits two men is a question', () => {
  const roster = matchRoster('Chaim', MEN);
  assert.equal(roster.matched.length, 0);
  assert.equal(roster.ambiguous[0].options.length, 2);
});

test('a partial word that fits only one man matches him', () => {
  assert.deepEqual(ids('Abishour'), ['abishour']);
  assert.deepEqual(ids('Schwed'), ['schwed']);
});

test('“Tzvi” fits Tzvi Bloch exactly, so Tzviki does not make it a question', () => {
  assert.deepEqual(ids('Tzvi'), ['bloch']);
});

test('several men on one line, separated by commas, are each matched', () => {
  assert.deepEqual(ids('Yosef Rubinfeld, Dovi Schwed, Tzvi Bloch'), [
    'yosef',
    'schwed',
    'bloch',
  ]);
});

test('a comma line is only split when the whole line fits nobody', () => {
  // "Rubinfeld, Yosef" fits a man as it stands, so it is never split into
  // "Rubinfeld" (two men) and "Yosef" (one).
  const roster = matchRoster('Rubinfeld, Yosef', MEN);
  assert.equal(roster.matched.length, 1);
  assert.equal(roster.ambiguous.length, 0);
});

test('a comma line with one name nobody has is left whole to be read', () => {
  const roster = matchRoster('Yosef Rubinfeld, Shloimy Katz', MEN);
  assert.deepEqual(roster.matched, []);
  assert.deepEqual(roster.unmatched, ['Yosef Rubinfeld, Shloimy Katz']);
});

test('the same man twice on the list is marked once', () => {
  const roster = matchRoster('Dovi Schwed\nSchwed\nDovi Schwed', MEN);
  assert.deepEqual(roster.matched.map((hit) => hit.person.id), ['schwed']);
});

test('what was pasted is kept beside what it matched', () => {
  const roster = matchRoster('rubinfeld, yosef', MEN);
  assert.equal(roster.matched[0].line, 'rubinfeld, yosef');
  assert.equal(roster.matched[0].person.name, 'Yosef Rubinfeld');
});

test('an empty paste matches nothing at all', () => {
  const roster = matchRoster('   \n\n  ', MEN);
  assert.deepEqual(roster, { matched: [], ambiguous: [], unmatched: [] });
});

test('case and spacing make no difference', () => {
  assert.deepEqual(ids('   YOSEF   RUBINFELD   '), ['yosef']);
});

test('candidatesFor is the whole list only when asked about nothing', () => {
  assert.deepEqual(candidatesFor('', MEN), []);
});
