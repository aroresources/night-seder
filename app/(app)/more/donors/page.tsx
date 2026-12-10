import { DonorForm } from '@/components/donor-form';
import { DonorList } from '@/components/donor-list';
import { ScreenHeader } from '@/components/ui';
import { getDonations, getDonors } from '@/lib/queries';

export default async function DonorsPage() {
  const [donors, donations] = await Promise.all([getDonors(), getDonations()]);

  const totals: Record<string, { cents: number; count: number }> = {};
  for (const donation of donations) {
    const current = totals[donation.donor_id] ?? { cents: 0, count: 0 };
    current.cents += donation.amount_cents;
    current.count += 1;
    totals[donation.donor_id] = current;
  }

  return (
    <>
      <ScreenHeader
        title="Donors"
        subtitle={`${donors.length} ${donors.length === 1 ? 'donor' : 'donors'}`}
        back={{ href: '/more/donations', label: 'Donations' }}
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <DonorForm />
        <DonorList donors={donors} totals={totals} />
      </div>
    </>
  );
}
