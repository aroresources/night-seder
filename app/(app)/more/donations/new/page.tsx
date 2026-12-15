import Link from 'next/link';

import { RecordDonationForm } from '@/components/record-donation-form';
import { ScreenHeader } from '@/components/ui';
import { getCampaigns, getDonors } from '@/lib/queries';

export default async function RecordDonationPage() {
  const [donors, campaigns] = await Promise.all([getDonors(), getCampaigns()]);

  return (
    <>
      <ScreenHeader
        title="Record a gift"
        back={{ href: '/more/donations', label: 'Donations' }}
        action={
          <Link href="/more/donors" className="text-[17px] text-accent">
            Donors
          </Link>
        }
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <RecordDonationForm donors={donors} campaigns={campaigns} />
      </div>
    </>
  );
}
