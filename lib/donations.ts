/**
 * Working out what a set of donations adds up to.
 *
 * Kept away from the database and the screens so it can be tested on plain
 * objects: the money is the part that has to be right, and a total that is
 * wrong by a cent is worse than no total at all.
 */

import type { CalendarDate } from './dates.ts';
import type { Campaign, Donation, DonationMethod } from './types.ts';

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
