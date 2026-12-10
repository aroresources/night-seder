'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { createCampaign, deleteCampaign, setCampaignActive } from '@/app/actions/donations';
import { today } from '@/lib/dates';
import { campaignLabel } from '@/lib/donations';
import { formatCents } from '@/lib/money';
import type { Campaign } from '@/lib/types';

import { Button, inputClasses } from './ui';

/**
 * What gifts can be given for.
 *
 * A campaign carries a year because the annual ones come round: "Dinner 2026"
 * and "Dinner 2027" have to total separately or neither number means
 * anything. Leave the year empty for something that simply runs on.
 */
export function CampaignManager({
  campaigns,
  totals,
}: {
  campaigns: Campaign[];
  /** Campaign id -> what has been given to it, so closing one is informed. */
  totals: Record<string, { cents: number; count: number }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const form = event.currentTarget;
          setError(null);
          startTransition(async () => {
            try {
              await createCampaign(data);
              form.reset();
              router.refresh();
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "Couldn't save.");
            }
          });
        }}
        className="px-4 pt-4"
      >
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
          <label className="block">
            <span className="mb-1 block text-[13px] text-ink-secondary">Name</span>
            <input name="name" placeholder="Dinner" required className={inputClasses} />
          </label>

          <label className="block">
            <span className="mb-1 block text-[13px] text-ink-secondary">
              Year (leave empty if it runs on)
            </span>
            <input
              name="year"
              inputMode="numeric"
              placeholder={today().slice(0, 4)}
              className={inputClasses}
            />
          </label>

          {error ? <p className="text-[15px] text-danger">{error}</p> : null}

          <div>
            <Button type="submit" variant="filled" disabled={pending}>
              {pending ? 'Saving' : 'Add'}
            </Button>
          </div>
        </div>
      </form>

      <section className="px-4 pb-4">
        <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">Campaigns</h2>
        <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
          {campaigns.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-secondary">
              None yet. Everything counts as General until there is one.
            </p>
          ) : (
            campaigns.map((campaign) => {
              const total = totals[campaign.id] ?? { cents: 0, count: 0 };
              return (
                <div key={campaign.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px]">
                      {campaignLabel(campaign)}
                      {campaign.active ? '' : ' · closed'}
                    </p>
                    <p className="truncate text-[13px] text-ink-secondary">
                      {formatCents(total.cents)} from {total.count}{' '}
                      {total.count === 1 ? 'gift' : 'gifts'}
                    </p>
                  </div>
{/* Deletable only while nobody has given to it: that one is a typo.
                      The moment a gift lands, Close is the only way out. */}
                  {total.count === 0 ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Delete ${campaignLabel(campaign)}? Nothing has been given to it.`,
                          )
                        ) {
                          return;
                        }
                        startTransition(async () => {
                          try {
                            await deleteCampaign(campaign.id);
                            router.refresh();
                          } catch (problem) {
                            setError(
                              problem instanceof Error ? problem.message : "Couldn't delete that.",
                            );
                          }
                        });
                      }}
                      className="shrink-0 text-[15px] text-danger"
                    >
                      Delete
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        try {
                          await setCampaignActive(campaign.id, !campaign.active);
                          router.refresh();
                        } catch {
                          setError("Couldn't change that.");
                        }
                      })
                    }
                    className="shrink-0 text-[15px] text-accent"
                  >
                    {campaign.active ? 'Close' : 'Reopen'}
                  </button>
                </div>
              );
            })
          )}
        </div>
        <p className="px-1 pt-2 text-[13px] text-ink-secondary">
          Closing one keeps every gift given to it and only takes it out of the pickers. One
          nobody has given to yet can be deleted outright.
        </p>
      </section>
    </>
  );
}
