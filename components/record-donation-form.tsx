'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

import { recordDonation } from '@/app/actions/donations';
import { today } from '@/lib/dates';
import { campaignLabel } from '@/lib/donations';
import { DONATION_METHODS } from '@/lib/types';
import type { DonorDetails } from '@/lib/donations';
import type { Campaign } from '@/lib/types';

import { DonorPicker } from './donor-picker';
import { Button, inputClasses } from './ui';

/**
 * Recording a gift.
 *
 * "Save and add another" keeps the date, the method and the purpose and
 * clears only the donor and the amount, because gifts arrive in batches —
 * a dinner's worth of cheques, a month of the processor's statement — and
 * re-choosing the same campaign thirty times is how a person gives up.
 */
export function RecordDonationForm({
  donors,
  campaigns,
}: {
  donors: DonorDetails[];
  campaigns: Campaign[];
}) {
  const [donorId, setDonorId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const donorRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const active = donors.filter((donor) => donor.active);
  const openCampaigns = campaigns.filter((campaign) => campaign.active);

  /**
   * The donor sits in a hidden input, which the browser will not check for
   * us, so an empty one is caught here instead of reaching the server.
   */
  function valid(form: HTMLFormElement): boolean {
    if (!donorId) {
      setError('Choose who gave it.');
      donorRef.current?.focus();
      return false;
    }
    return form.reportValidity();
  }

  function submit(form: HTMLFormElement, again: boolean) {
    const data = new FormData(form);
    setError(null);
    startTransition(async () => {
      try {
        await recordDonation(data);
        if (again) {
          // Keep date, method and purpose; clear who and how much.
          const amount = form.elements.namedItem('amount') as HTMLInputElement | null;
          const reference = form.elements.namedItem('reference') as HTMLInputElement | null;
          setDonorId('');
          if (amount) amount.value = '';
          if (reference) reference.value = '';
          router.refresh();
          donorRef.current?.focus();
        } else {
          router.push('/more/donations');
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Couldn't save it.");
      }
    });
  }

  if (active.length === 0) {
    return (
      <div className="px-4 pt-4">
        <p className="rounded-xl bg-surface p-4 text-[15px] text-ink-secondary">
          There are no donors yet. Add one first and he will show up here.
        </p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid(event.currentTarget)) return;
        submit(event.currentTarget, false);
      }}
      className="px-4 pt-4"
    >
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
        {/* Not a <label>: the names drop down inside this, and a label
            that contains a list of buttons sends every tap to the box. */}
        <div className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Who gave it</span>
          <DonorPicker
            label="Who gave it"
            donors={active}
            value={donorId}
            onChange={(id) => {
              setDonorId(id);
              setError(null);
            }}
            inputRef={donorRef}
          />
        </div>

        <div className="flex gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">How much</span>
            <input
              name="amount"
              inputMode="decimal"
              placeholder="180"
              required
              className={inputClasses}
            />
          </label>

          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">When</span>
            <input
              type="date"
              name="date"
              defaultValue={today()}
              required
              className={inputClasses}
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">How it came</span>
          <select name="method" defaultValue="zelle" className={inputClasses}>
            {DONATION_METHODS.map((method) => (
              <option key={method.value} value={method.value}>
                {method.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">What for</span>
          <select name="campaign_id" defaultValue="" className={inputClasses}>
            <option value="">General</option>
            {openCampaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaignLabel(campaign)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">
            Reference (optional)
          </span>
          <input
            name="reference"
            placeholder="Cheque number, transaction id"
            className={inputClasses}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Note (optional)</span>
          <input name="notes" className={inputClasses} />
        </label>

        {error ? <p className="text-[15px] text-danger">{error}</p> : null}

        <div className="flex gap-2">
          <Button type="submit" variant="filled" disabled={pending}>
            {pending ? 'Saving' : 'Save'}
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              const form = formRef.current;
              if (!form) return;
              if (!valid(form)) return;
              submit(form, true);
            }}
          >
            Save and add another
          </Button>
        </div>
      </div>
    </form>
  );
}
