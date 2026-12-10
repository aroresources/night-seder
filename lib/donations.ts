/**
 * Working out what a set of donations adds up to.
 *
 * Kept away from the database and the screens so it can be tested on plain
 * objects: the money is the part that has to be right, and a total that is
 * wrong by a cent is worse than no total at all.
 */

import type { CalendarDate } from './dates.ts';
import { compareByName } from './names.ts';
import type { Campaign, Donation, DonationMethod, Donor, Person } from './types.ts';

/** "Dinner 2026", or just "Dinner" for something that runs on and on. */
export function campaignLabel(campaign: Campaign): string {
  return campaign.year ? `${campaign.name} ${campaign.year}` : campaign.name;
}

export interface DonationFilters {
  /** Inclusive. An empty string means no bound. */
  from?: string;
  to?: string;
  /** A campaign id, 'general' for gifts given to nothing in particular, or ''. */
  campaign?: string;
  method?: DonationMethod | '';
  /** Matched against the donor's name, case-insensitively. */
  search?: string;
}

/**
 * One donation against the filters.
 *
 * `names` maps donor id to his name, because a donation row holds only the
 * id and the search box is the one filter that asks about the donor rather
 * than the gift.
 */
export function matches(
  donation: Donation,
  filters: DonationFilters,
  names: Map<string, string>,
): boolean {
  const { from, to, campaign, method, search } = filters;

  if (from && donation.date < from) return false;
  if (to && donation.date > to) return false;
  if (method && donation.method !== method) return false;

  if (campaign === 'general') {
    if (donation.campaign_id !== null) return false;
  } else if (campaign) {
    if (donation.campaign_id !== campaign) return false;
  }

  if (search) {
    const needle = search.trim().toLowerCase();
    if (needle) {
      const name = names.get(donation.donor_id) ?? '';
      if (!name.toLowerCase().includes(needle)) return false;
    }
  }

  return true;
}

export interface Totals {
  /** Whole cents, never a float. */
  cents: number;
  count: number;
  /** How many different people gave, which is not the number of gifts. */
  donors: number;
  byMethod: { method: DonationMethod; cents: number; count: number }[];
  /** Campaign id, or null for general. Biggest first. */
  byCampaign: { campaignId: string | null; cents: number; count: number }[];
}

/**
 * Add up a set of donations.
 *
 * The breakdowns come back biggest-first, since the question a total answers
 * is usually "where did most of it come from".
 */
export function summarise(donations: Donation[]): Totals {
  let cents = 0;
  const donors = new Set<string>();
  const methods = new Map<DonationMethod, { cents: number; count: number }>();
  const campaigns = new Map<string | null, { cents: number; count: number }>();

  for (const donation of donations) {
    cents += donation.amount_cents;
    donors.add(donation.donor_id);

    const method = methods.get(donation.method) ?? { cents: 0, count: 0 };
    method.cents += donation.amount_cents;
    method.count += 1;
    methods.set(donation.method, method);

    const campaign = campaigns.get(donation.campaign_id) ?? { cents: 0, count: 0 };
    campaign.cents += donation.amount_cents;
    campaign.count += 1;
    campaigns.set(donation.campaign_id, campaign);
  }

  return {
    cents,
    count: donations.length,
    donors: donors.size,
    byMethod: [...methods]
      .map(([method, totals]) => ({ method, ...totals }))
      .sort((a, b) => b.cents - a.cents),
    byCampaign: [...campaigns]
      .map(([campaignId, totals]) => ({ campaignId, ...totals }))
      .sort((a, b) => b.cents - a.cents),
  };
}

/**
 * The first and last day of a calendar year, for the year buttons.
 * A tax year is the civil year, whatever the Jewish calendar is doing.
 */
export function yearRange(year: number): { from: CalendarDate; to: CalendarDate } {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/**
 * The years worth offering as one-tap filters: this one, and every year
 * something was actually given in.
 *
 * Taken from the gifts rather than counted back from today. A gift dated
 * ahead — a fund's grant letter that lands before the cheque, a dinner paid
 * for in advance — otherwise sits in the list with no chip that reaches it.
 */
export function givingYears(donations: Donation[], thisYear: number): number[] {
  const years = new Set<number>([thisYear]);
  for (const donation of donations) years.add(Number(donation.date.slice(0, 4)));
  return [...years].sort((first, second) => second - first);
}

/**
 * A donor as he should be shown.
 *
 * A donor who is one of the men in the program takes his name and contact
 * details from his person record, so a phone number corrected on his person
 * page is corrected here too and the two can never drift. His own columns sit
 * underneath as a fallback: if he is ever removed from people the link goes
 * null and his giving history still knows whose it was.
 *
 * Contact details fall back field by field rather than all or nothing. A
 * donor row may carry the posting address a receipt needs when the person
 * record has never had one.
 */
export interface DonorDetails {
  id: string;
  name: string;
  /**
   * The name in parts, for ordering — the man's own when he is linked.
   *
   * Carried rather than recovered from `name`: taking the last word as the
   * surname files "Yossi Teichman (VP)" under "(" and puts him above
   * everybody. The parts are already known here, so they are kept.
   */
  first_name: string | null;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  /** His person row, when he is one of the men. */
  personId: string | null;
  /** True when the name on screen came from the person record. */
  fromPerson: boolean;
}

export function resolveDonor(donor: Donor, person: Person | null): DonorDetails {
  return {
    id: donor.id,
    name: person ? person.name : donor.name,
    first_name: person ? person.first_name : donor.first_name,
    middle_name: person ? person.middle_name : null,
    last_name: person ? person.last_name : donor.last_name,
    email: person?.email ?? donor.email,
    phone: person?.phone ?? donor.phone,
    address: person?.address ?? donor.address,
    notes: donor.notes,
    active: donor.active,
    personId: person ? person.id : donor.person_id,
    fromPerson: person !== null,
  };
}

/**
 * Every donor, resolved and in surname order.
 *
 * Ordered after resolving rather than before: a linked man is listed under
 * the name his person record gives him, so the donor list and the attendance
 * lists read the same way round.
 */
export function resolveDonors(donors: Donor[], people: Person[]): DonorDetails[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  return donors
    .map((donor) => resolveDonor(donor, donor.person_id ? byId.get(donor.person_id) ?? null : null))
    .sort(compareByName);
}

/**
 * Lower-cased, and with the punctuation that nicknames and titles bring
 * turned into spaces, so `Eli “Raintree” Weiss` is three plain words and
 * `Yossi Teichman (VP)` does not hide behind a bracket.
 */
function searchable(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9@]+/g, ' ')
    .trim();
}

/**
 * The donors worth offering for what has been typed so far.
 *
 * Every word typed must appear somewhere, in any order, so "weiss eli" finds
 * Eli Weiss and so does "eli weiss". Men whose names *begin* with the words
 * typed come first: typing "ro" should offer Rosenberg before Aron, even
 * though both contain it.
 *
 * The email is searched too, which is the only way to tell two men of the
 * same name apart when you only have the address a cheque came with.
 *
 * An empty query returns everybody, in the order they came in — the list is
 * already in surname order, and re-sorting it would be a second opinion.
 */
export function searchDonors(donors: DonorDetails[], query: string): DonorDetails[] {
  const words = searchable(query).split(' ').filter(Boolean);
  if (words.length === 0) return donors;

  const beginning: DonorDetails[] = [];
  const anywhere: DonorDetails[] = [];

  for (const donor of donors) {
    const haystack = searchable(`${donor.name} ${donor.email ?? ''}`);
    if (!words.every((word) => haystack.includes(word))) continue;

    const parts = haystack.split(' ');
    if (words.every((word) => parts.some((part) => part.startsWith(word)))) beginning.push(donor);
    else anywhere.push(donor);
  }

  return [...beginning, ...anywhere];
}
