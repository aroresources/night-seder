'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { createDonor, setDonorActive, updateDonor } from '@/app/actions/donations';
import type { Donor } from '@/lib/types';

import { Button, inputClasses } from './ui';

/**
 * Adding or editing a donor.
 *
 * The surname is the only required field, as with a person. An organisation —
 * a family foundation, a donor-advised fund — goes in that one field on its
 * own, which files it under its own name where somebody would look for it.
 */
export function DonorForm({ donor }: { donor?: Donor }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const form = event.currentTarget;
        setError(null);
        startTransition(async () => {
          try {
            if (donor) {
              await updateDonor(donor.id, data);
              router.refresh();
            } else {
              const id = await createDonor(data);
              form.reset();
              router.push(`/more/donors/${id}`);
            }
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Couldn't save.");
          }
        });
      }}
      className="px-4 pt-4"
    >
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
        <div className="flex gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">First name</span>
            <input
              name="first_name"
              defaultValue={donor?.first_name ?? ''}
              className={inputClasses}
            />
          </label>
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[13px] text-ink-secondary">Surname</span>
            <input
              name="last_name"
              defaultValue={donor?.last_name ?? ''}
              required
              className={inputClasses}
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Email (optional)</span>
          <input
            type="email"
            name="email"
            defaultValue={donor?.email ?? ''}
            className={inputClasses}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Phone (optional)</span>
          <input name="phone" defaultValue={donor?.phone ?? ''} className={inputClasses} />
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Address (optional)</span>
          <textarea
            name="address"
            rows={3}
            defaultValue={donor?.address ?? ''}
            className={inputClasses}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[13px] text-ink-secondary">Notes (optional)</span>
          <textarea
            name="notes"
            rows={2}
            defaultValue={donor?.notes ?? ''}
            className={inputClasses}
          />
        </label>

        {error ? <p className="text-[15px] text-danger">{error}</p> : null}

        <div className="flex gap-2">
          <Button type="submit" variant="filled" disabled={pending}>
            {pending ? 'Saving' : donor ? 'Save' : 'Add donor'}
          </Button>

          {donor ? (
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  try {
                    await setDonorActive(donor.id, !donor.active);
                    router.refresh();
                  } catch {
                    setError("Couldn't change that.");
                  }
                })
              }
            >
              {donor.active ? 'Make inactive' : 'Make active'}
            </Button>
          ) : null}
        </div>

        {donor ? (
          <p className="text-[13px] text-ink-tertiary">
            A donor is never deleted — what he gave is a record of money that arrived. Making
            him inactive only takes him out of the pickers.
          </p>
        ) : null}
      </div>
    </form>
  );
}
