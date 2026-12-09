import Link from 'next/link';

import { DonorForm } from '@/components/donor-form';
import { Chip, ScreenHeader } from '@/components/ui';
import { formatCents } from '@/lib/money';
import { getDonations, getDonors } from '@/lib/queries';

export default async function DonorsPage() {
  const [donors, donations] = await Promise.all([getDonors(), getDonations()]);

  const totals = new Map<string, { cents: number; count: number }>();
  for (const donation of donations) {
    const current = totals.get(donation.donor_id) ?? { cents: 0, count: 0 };
    current.cents += donation.amount_cents;
    current.count += 1;
    totals.set(donation.donor_id, current);
  }

  // Inactive ones go to the bottom rather than away: what they gave is still
  // in every total, so hiding them would make the list disagree with the sums.
  const ordered = [...donors].sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <>
      <ScreenHeader
        title="Donors"
        subtitle={`${donors.length} ${donors.length === 1 ? 'donor' : 'donors'}`}
        back={{ href: '/more/donations', label: 'Donations' }}
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <DonorForm />

        <section className="px-4 pb-4">
          <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">Everyone</h2>
          <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
            {ordered.length === 0 ? (
              <p className="px-4 py-3 text-[15px] text-ink-secondary">
                Nobody yet. Add the first one above.
              </p>
            ) : (
              ordered.map((donor) => {
                const total = totals.get(donor.id) ?? { cents: 0, count: 0 };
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
                    <p className="shrink-0 text-[15px] tabular-nums">
                      {formatCents(total.cents)}
                    </p>
                    <span aria-hidden className="text-[17px] leading-none text-ink-tertiary">
                      &rsaquo;
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>
    </>
  );
}
