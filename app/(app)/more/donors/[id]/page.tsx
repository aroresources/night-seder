import Link from 'next/link';
import { notFound } from 'next/navigation';

import { DonorForm } from '@/components/donor-form';
import { Group, LinkRow, Row, ScreenHeader } from '@/components/ui';
import { formatShortDate } from '@/lib/dates';
import { campaignLabel, summarise } from '@/lib/donations';
import { formatCents } from '@/lib/money';
import { getCampaigns, getDonations, getDonorDetail } from '@/lib/queries';
import { donationMethodLabel } from '@/lib/types';

export default async function DonorPage(props: PageProps<'/more/donors/[id]'>) {
  const { id } = await props.params;

  const [found, donations, campaigns] = await Promise.all([
    getDonorDetail(id),
    getDonations(id),
    getCampaigns(),
  ]);
  if (!found) notFound();
  const { donor, details, person } = found;

  const totals = summarise(donations);
  const campaignsById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));

  return (
    <>
      <ScreenHeader
        title={details.name}
        subtitle={donor.active ? undefined : 'Inactive'}
        back={{ href: '/more/donors', label: 'Donors' }}
        action={
          <Link href="/more/donations/new" className="text-[17px] text-accent">
            Record
          </Link>
        }
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        {person ? (
          <Group title="In the program">
            <LinkRow href={`/more/people/${person.id}`} detail={person.active ? undefined : 'left'}>
              {person.name}
            </LinkRow>
          </Group>
        ) : null}

        <Group title="Given">
          <Row>
            <span className="min-w-0 flex-1 text-[17px]">All time</span>
            <span className="text-[17px] tabular-nums">{formatCents(totals.cents)}</span>
          </Row>
          <Row>
            <span className="min-w-0 flex-1 text-[15px] text-ink-secondary">
              {totals.count} {totals.count === 1 ? 'gift' : 'gifts'}
            </span>
          </Row>
        </Group>

        <section className="px-4">
          <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">History</h2>
          <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
            {donations.length === 0 ? (
              <p className="px-4 py-3 text-[15px] text-ink-secondary">Nothing recorded yet.</p>
            ) : (
              donations.map((donation) => {
                const campaign = donation.campaign_id
                  ? campaignsById.get(donation.campaign_id)
                  : null;
                return (
                  <div key={donation.id} className="px-4 py-2.5">
                    <div className="flex items-baseline gap-3">
                      <p className="min-w-0 flex-1 truncate text-[17px]">
                        {formatShortDate(donation.date)}
                      </p>
                      <p className="shrink-0 text-[17px] tabular-nums">
                        {formatCents(donation.amount_cents)}
                      </p>
                    </div>
                    <p className="truncate text-[13px] text-ink-secondary">
                      {donationMethodLabel(donation.method)} ·{' '}
                      {campaign ? campaignLabel(campaign) : 'General'}
                      {donation.reference ? ` · ${donation.reference}` : ''}
                    </p>
                    {donation.notes ? (
                      <p className="truncate text-[13px] text-ink-tertiary">{donation.notes}</p>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <h2 className="px-5 pt-5 pb-0 text-[13px] font-medium text-ink-secondary">Details</h2>
        {person ? (
          <p className="px-5 pb-1 pt-1 text-[13px] text-ink-tertiary">
            His name and contact details are shown from his page in the program, so they only
            have to be corrected there. What is typed below is kept underneath and used if he is
            ever removed from the program — what he gave should never lose whose it was.
          </p>
        ) : null}
        <DonorForm donor={donor} />
      </div>
    </>
  );
}
