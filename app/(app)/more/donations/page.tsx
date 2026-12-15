import Link from 'next/link';

import { DonationList } from '@/components/donation-list';
import { Group, LinkRow, ScreenHeader } from '@/components/ui';
import { getCampaigns, getDonations, getDonors } from '@/lib/queries';

/**
 * Every gift, with the filters and the totals over it.
 *
 * The whole set is read rather than a page of it: the totals are the point of
 * the screen, and a total over the first fifty rows would be a lie told
 * confidently.
 */
export default async function DonationsPage() {
  const [donations, donors, campaigns] = await Promise.all([
    getDonations(),
    getDonors(),
    getCampaigns(),
  ]);

  return (
    <>
      <ScreenHeader
        title="Donations"
        subtitle={`${donations.length} ${donations.length === 1 ? 'gift' : 'gifts'}`}
        back={{ href: '/more', label: 'More' }}
        action={
          <Link href="/more/donations/new" className="text-[17px] text-accent">
            Record
          </Link>
        }
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <Group className="pt-2">
          <LinkRow href="/more/donors" detail={String(donors.length)}>
            Donors
          </LinkRow>
          <LinkRow href="/more/donations/campaigns" detail={String(campaigns.length)}>
            Campaigns
          </LinkRow>
        </Group>

        <DonationList donations={donations} donors={donors} campaigns={campaigns} />
      </div>
    </>
  );
}
