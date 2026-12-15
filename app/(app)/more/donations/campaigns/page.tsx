import { CampaignManager } from '@/components/campaign-manager';
import { ScreenHeader } from '@/components/ui';
import { getCampaigns, getDonations } from '@/lib/queries';

export default async function CampaignsPage() {
  const [campaigns, donations] = await Promise.all([getCampaigns(), getDonations()]);

  // What each has taken, so closing one is a decision rather than a guess.
  const totals: Record<string, { cents: number; count: number }> = {};
  for (const donation of donations) {
    if (!donation.campaign_id) continue;
    const current = totals[donation.campaign_id] ?? { cents: 0, count: 0 };
    current.cents += donation.amount_cents;
    current.count += 1;
    totals[donation.campaign_id] = current;
  }

  return (
    <>
      <ScreenHeader
        title="Campaigns"
        subtitle="What a gift can be given for"
        back={{ href: '/more/donations', label: 'Donations' }}
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <CampaignManager campaigns={campaigns} totals={totals} />
      </div>
    </>
  );
}
