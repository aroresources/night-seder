'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteDonation } from '@/app/actions/donations';
import { formatShortDate, today } from '@/lib/dates';
import { campaignLabel, givingYears, matches, summarise, yearRange } from '@/lib/donations';
import type { DonationFilters } from '@/lib/donations';
import { formatCents } from '@/lib/money';
import { donationMethodLabel, DONATION_METHODS } from '@/lib/types';
import type { DonorDetails } from '@/lib/donations';
import type { Campaign, Donation, DonationMethod } from '@/lib/types';

import { useToast } from './toast';
import { inputClasses } from './ui';

/** Turn a value into a CSV field, quoting only when it has to. */
function csvField(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Every donation, with the filters over the top and the totals underneath.
 *
 * Filtering happens here rather than in the database: the whole set is
 * already loaded for the totals, a shul's giving is thousands of rows rather
 * than millions, and a filter that answers the moment you touch it is worth
 * more than one that is theoretically tidier.
 */
export function DonationList({
  donations,
  donors,
  campaigns,
}: {
  donations: Donation[];
  donors: DonorDetails[];
  campaigns: Campaign[];
}) {
  const [filters, setFilters] = useState<DonationFilters>({});
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const names = useMemo(
    () => new Map(donors.map((donor) => [donor.id, donor.name])),
    [donors],
  );
  const campaignsById = useMemo(
    () => new Map(campaigns.map((campaign) => [campaign.id, campaign])),
    [campaigns],
  );

  const visible = useMemo(
    () => donations.filter((donation) => matches(donation, filters, names)),
    [donations, filters, names],
  );
  const totals = useMemo(() => summarise(visible), [visible]);

  function set(patch: Partial<DonationFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  const thisYear = Number(today().slice(0, 4));
  /** Which quick range is on, so the chip can show it. */
  const years = useMemo(() => givingYears(donations, thisYear), [donations, thisYear]);

  const activeYear = years.find((year) => {
    const range = yearRange(year);
    return filters.from === range.from && filters.to === range.to;
  });

  function pickYear(year: number) {
    if (activeYear === year) set({ from: '', to: '' });
    else set(yearRange(year));
  }

  function nameOf(donation: Donation) {
    return names.get(donation.donor_id) ?? 'Unknown donor';
  }

  function campaignOf(donation: Donation) {
    if (!donation.campaign_id) return 'General';
    const campaign = campaignsById.get(donation.campaign_id);
    return campaign ? campaignLabel(campaign) : 'General';
  }

  function downloadCsv() {
    const header = ['Donor', 'Date', 'Amount', 'Method', 'Purpose', 'Reference', 'Notes'];
    const lines = [
      header.join(','),
      ...visible.map((donation) =>
        [
          csvField(nameOf(donation)),
          donation.date,
          // Dollars with two decimals: a spreadsheet reads it as money, and
          // an accountant should never have to divide by a hundred.
          (donation.amount_cents / 100).toFixed(2),
          csvField(donationMethodLabel(donation.method)),
          csvField(campaignOf(donation)),
          csvField(donation.reference ?? ''),
          csvField(donation.notes ?? ''),
        ].join(','),
      ),
    ];

    // The leading \ufeff is what tells Excel the file is UTF-8. Without it
    // Eli “Raintree” Weiss opens as mojibake, and so does every name with an
    // accent in it.
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `donations-${today()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function remove(donation: Donation) {
    const ok = window.confirm(
      `Remove ${formatCents(donation.amount_cents)} from ${nameOf(donation)} on ` +
        `${formatShortDate(donation.date)}? This cannot be undone.`,
    );
    if (!ok) return;
    startTransition(async () => {
      try {
        await deleteDonation(donation.id);
        router.refresh();
      } catch {
        toast("Couldn't remove it.");
      }
    });
  }

  return (
    <>
      <div className="flex flex-col gap-3 px-4 pt-4">
        <input
          type="search"
          value={filters.search ?? ''}
          onChange={(event) => set({ search: event.target.value })}
          placeholder="Find a donor"
          aria-label="Find a donor"
          className={inputClasses}
        />

        <div className="flex gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">From</span>
            <input
              type="date"
              value={filters.from ?? ''}
              onChange={(event) => set({ from: event.target.value })}
              className={inputClasses}
            />
          </label>
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">To</span>
            <input
              type="date"
              value={filters.to ?? ''}
              onChange={(event) => set({ to: event.target.value })}
              className={inputClasses}
            />
          </label>
        </div>

        <div className="flex gap-2 overflow-x-auto">
          {years.map((year) => (
            <button
              key={year}
              type="button"
              onClick={() => pickYear(year)}
              aria-pressed={activeYear === year}
              className={`min-h-[2.25rem] shrink-0 rounded-full px-3 text-[15px] ${
                activeYear === year ? 'bg-accent text-on-accent' : 'bg-surface text-ink-secondary'
              }`}
            >
              {year}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilters({})}
            className="min-h-[2.25rem] shrink-0 rounded-full bg-surface px-3 text-[15px] text-ink-secondary"
          >
            Clear
          </button>
        </div>

        <div className="flex gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">Purpose</span>
            <select
              value={filters.campaign ?? ''}
              onChange={(event) => set({ campaign: event.target.value })}
              className={inputClasses}
            >
              <option value="">Any</option>
              <option value="general">General</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaignLabel(campaign)}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">Method</span>
            <select
              value={filters.method ?? ''}
              onChange={(event) => set({ method: event.target.value as DonationMethod | '' })}
              className={inputClasses}
            >
              <option value="">Any</option>
              {DONATION_METHODS.map((method) => (
                <option key={method.value} value={method.value}>
                  {method.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* The answer, before the list of rows that makes it up. */}
      <section className="px-4 pt-4">
        <div className="rounded-xl bg-surface p-4">
          <p className="text-[28px] font-medium tabular-nums">{formatCents(totals.cents)}</p>
          <p className="text-[13px] text-ink-secondary">
            {totals.count} {totals.count === 1 ? 'gift' : 'gifts'} from {totals.donors}{' '}
            {totals.donors === 1 ? 'donor' : 'donors'}
            {visible.length !== donations.length ? ` · filtered from ${donations.length}` : ''}
          </p>

          {totals.count > 0 ? (
            <div className="mt-3 flex gap-4">
              <button
                type="button"
                onClick={() => setShowBreakdown(!showBreakdown)}
                className="text-[15px] text-accent"
              >
                {showBreakdown ? 'Hide breakdown' : 'Breakdown'}
              </button>
              <button type="button" onClick={downloadCsv} className="text-[15px] text-accent">
                Export CSV
              </button>
            </div>
          ) : null}

          {showBreakdown && totals.count > 0 ? (
            <div className="mt-4 flex flex-col gap-4">
              <div>
                <h3 className="pb-1 text-[13px] font-medium text-ink-secondary">By method</h3>
                {totals.byMethod.map((row) => (
                  <div key={row.method} className="flex items-baseline gap-2 py-0.5">
                    <span className="min-w-0 flex-1 truncate text-[15px]">
                      {donationMethodLabel(row.method)}
                    </span>
                    <span className="text-[13px] text-ink-tertiary">{row.count}</span>
                    <span className="text-[15px] tabular-nums">{formatCents(row.cents)}</span>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="pb-1 text-[13px] font-medium text-ink-secondary">By purpose</h3>
                {totals.byCampaign.map((row) => {
                  const campaign = row.campaignId ? campaignsById.get(row.campaignId) : null;
                  return (
                    <div key={row.campaignId ?? 'general'} className="flex items-baseline gap-2 py-0.5">
                      <span className="min-w-0 flex-1 truncate text-[15px]">
                        {campaign ? campaignLabel(campaign) : 'General'}
                      </span>
                      <span className="text-[13px] text-ink-tertiary">{row.count}</span>
                      <span className="text-[15px] tabular-nums">{formatCents(row.cents)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="px-4 pb-4">
        <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">
          {visible.length === donations.length ? 'Every gift' : 'Matching gifts'}
        </h2>
        <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
          {visible.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-secondary">
              {donations.length === 0
                ? 'Nothing recorded yet.'
                : 'Nothing matches those filters.'}
            </p>
          ) : (
            visible.map((donation) => (
              <div key={donation.id} className="px-4 py-2.5">
                <div className="flex items-baseline gap-3">
                  <p className="min-w-0 flex-1 truncate text-[17px]">{nameOf(donation)}</p>
                  <p className="shrink-0 text-[17px] tabular-nums">
                    {formatCents(donation.amount_cents)}
                  </p>
                </div>
                <p className="truncate text-[13px] text-ink-secondary">
                  {formatShortDate(donation.date)} · {donationMethodLabel(donation.method)} ·{' '}
                  {campaignOf(donation)}
                  {donation.reference ? ` · ${donation.reference}` : ''}
                </p>
                {donation.notes ? (
                  <p className="truncate text-[13px] text-ink-tertiary">{donation.notes}</p>
                ) : null}
                <button
                  type="button"
                  onClick={() => remove(donation)}
                  disabled={pending}
                  className="pt-1 text-[13px] text-danger"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </>
  );
}
