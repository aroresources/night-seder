/**
 * Matching a pasted list of names against the men on a programme.
 *
 * The whole point of this file is that a guess is never made silently. A
 * wrong name typed into the people list is visible on his page forever; a
 * wrong attendance tick is invisible and quietly rots the percentages. So a
 * line matches exactly one man or it comes back to be decided by hand.
 *
 * Kept away from the screens and the database so it can be tested on plain
 * objects.
 */

import { nameWords } from './names.ts';

export interface Candidate {
  id: string;
  name: string;
}

export interface Matched {
  /** The line as it was pasted, for showing what produced this. */
  line: string;
  person: Candidate;
}

export interface Ambiguous {
  line: string;
  /** More than one man fits. Which one is a question, not a guess. */
  options: Candidate[];
}

export interface Roster {
  matched: Matched[];
  ambiguous: Ambiguous[];
  /** Lines that fit nobody, kept as typed so they can be read and fixed. */
  unmatched: string[];
}

/**
 * Split pasted text into one name per line.
 *
 * Numbering and bullets are stripped, because a list copied out of a message
 * usually arrives as "1. Yosef Rubinfeld". Blank lines go.
 */
export function rosterLines(text: string): string[] {
  return text
    .split(/[\n;]/)
    .map((line) => line.replace(/^\s*(?:[-*•–—]|\d+[.)])\s*/, '').trim())
    .filter((line) => nameWords(line).length > 0);
}

/**
 * The men a single line could mean.
 *
 * An exact name wins outright. Otherwise every word typed has to begin a word
 * of his name, in any order — so "weiss eli" finds Eli “Raintree” Weiss, and
 * so does "eli weiss". If that leaves several and exactly one of them matches
 * every word in full, he is the one: "Chaim Weiss" should not be a question
 * merely because a Weissman is also on the list.
 */
export function candidatesFor(line: string, people: readonly Candidate[]): Candidate[] {
  const words = nameWords(line);
  if (words.length === 0) return [];
  const typed = words.join(' ');

  const exact = people.filter((person) => nameWords(person.name).join(' ') === typed);
  if (exact.length > 0) return exact;

  const fits = people.filter((person) => {
    const parts = nameWords(person.name);
    return words.every((word) => parts.some((part) => part.startsWith(word)));
  });
  if (fits.length < 2) return fits;

  const whole = fits.filter((person) => {
    const parts = nameWords(person.name);
    return words.every((word) => parts.includes(word));
  });
  return whole.length === 1 ? whole : fits;
}

/**
 * A pasted list against the men on the programme.
 *
 * A line nobody fits is tried again split on commas before being given up on,
 * which is what rescues "Yosef Rubinfeld, Dovi Schwed" pasted onto one line.
 * It is only tried after the whole line has failed, so "Rubinfeld, Yosef" —
 * one man, written surname first — is still read as one man.
 *
 * The same man named twice is marked once: a list that repeats him is a list,
 * not two people.
 */
export function matchRoster(text: string, people: readonly Candidate[]): Roster {
  const roster: Roster = { matched: [], ambiguous: [], unmatched: [] };
  const taken = new Set<string>();

  const place = (line: string) => {
    const options = candidatesFor(line, people);
    if (options.length === 1) {
      const person = options[0];
      if (taken.has(person.id)) return;
      taken.add(person.id);
      roster.matched.push({ line, person });
    } else if (options.length > 1) {
      roster.ambiguous.push({ line, options });
    } else {
      roster.unmatched.push(line);
    }
  };

  for (const line of rosterLines(text)) {
    if (candidatesFor(line, people).length > 0 || !line.includes(',')) {
      place(line);
      continue;
    }

    const parts = line
      .split(',')
      .map((part) => part.trim())
      .filter((part) => nameWords(part).length > 0);
    if (parts.length > 1 && parts.every((part) => candidatesFor(part, people).length > 0)) {
      for (const part of parts) place(part);
    } else {
      roster.unmatched.push(line);
    }
  }

  return roster;
}
