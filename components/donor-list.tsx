'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { searchDonors } from '@/lib/donations';
import type { DonorDetails } from '@/lib/donations';
import { formatCents } from '@/lib/money';

import { Chip, inputClasses } from './ui';

/**
 * Everybody who might give, with a box to find one of them.
 *
 * Inactive donors go to the bottom rather than away: what they gave is still
 * in every total, so hiding them would make the list disagree with the sums.
 */
export function DonorList({
  donors,
  totals,
}: {
  donors: DonorDetails[];
  /** Donor id -> what he has given. Missing means nothing yet. */
  totals: Record<string, { cents: number; count: number }>;
}) {
  const [search, setSearch] = useState('');

  const visible = useMemo(
    // Sorting after searching, and stably, so the men still giving stay above
    // the ones who have stopped without disturbing how well each name matched.
    () => searchDonors(donors, search).sort((a, b) => Number(b.active) - Number(a.active)),
    [donors, search],
  );

  return (
    <section className="px-4 pb-4">
      <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">Everyone</h2>

      {donors.length > 0 ? (
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Find a donor"
          aria-label="Find a donor"
          className={`${inputClasses} mb-3`}
        />
      ) : null}

      <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
        {donors.length === 0 ? (
          <p className="px-4 py-3 text-[15px] text-ink-secondary">
            Nobody yet. Add the first one above.
          </p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-3 text-[15px] text-ink-secondary">Nobody matches.</p>
        ) : (
          visible.map((donor) => {
            const total = totals[donor.id] ?? { cents: 0, count: 0 };
            return (
              <Link
                key={donor.id}
                href={`/more/donors/${donor.id}`}
                className="flex min-h-[2.75rem] items-center gap-3 px-4 py-2.5 active:bg-surface-pressed"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px]">
                    {donor.name} {donor.active ? null : <Chip>inactive</Chip>}
                  </p>
                  <p className="truncate text-[13px] text-ink-secondary">
                    {total.count === 0
                      ? 'Nothing yet'
                      : `${total.count} ${total.count === 1 ? 'gift' : 'gifts'}`}
                    {donor.email ? ` · ${donor.email}` : ''}
                  </p>
                </div>
                <p className="shrink-0 text-[15px] tabular-nums">{formatCents(total.cents)}</p>
                <span aria-hidden className="text-[17px] leading-none text-ink-tertiary">
                  &rsaquo;
                </span>
              </Link>
            );
          })
        )}
      </div>
    </section>
  );
}
