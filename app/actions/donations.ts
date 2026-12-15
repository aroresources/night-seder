'use server';

import { revalidatePath } from 'next/cache';

import { parseDollars } from '@/lib/money';
import { supabaseServer } from '@/lib/supabase/server';
import type { DonationMethod } from '@/lib/types';
import { DONATION_METHODS } from '@/lib/types';

import { date, optionalText, text } from './form';

function refresh() {
  // A gift changes the donor's page, the list and every total on it.
  revalidatePath('/', 'layout');
}

function readMethod(form: FormData): DonationMethod {
  const value = text(form, 'method');
  const found = DONATION_METHODS.find((m) => m.value === value);
  if (!found) throw new Error('Choose how it was given');
  return found.value;
}

/** Empty means general — given to the mosdos, not to anything in particular. */
function readCampaign(form: FormData): string | null {
  return optionalText(form, 'campaign_id');
}

// Donors ---------------------------------------------------------------

export async function createDonor(form: FormData): Promise<string> {
  const last_name = text(form, 'last_name');
  if (!last_name) throw new Error('A surname is required. An organisation goes here on its own.');

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('donors')
    .insert({
      first_name: optionalText(form, 'first_name'),
      last_name,
      email: optionalText(form, 'email'),
      phone: optionalText(form, 'phone'),
      address: optionalText(form, 'address'),
      notes: optionalText(form, 'notes'),
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);

  refresh();
  return data.id;
}

export async function updateDonor(id: string, form: FormData) {
  const last_name = text(form, 'last_name');
  if (!last_name) throw new Error('A surname is required');

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('donors')
    .update({
      first_name: optionalText(form, 'first_name'),
      last_name,
      email: optionalText(form, 'email'),
      phone: optionalText(form, 'phone'),
      address: optionalText(form, 'address'),
      notes: optionalText(form, 'notes'),
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}

/**
 * Take a donor out of the pickers without touching what he gave.
 *
 * There is no delete. A donor with gifts against him cannot be removed —
 * the database refuses it — because losing the record of money that arrived
 * is not a thing a wrong tap should be able to do.
 */
export async function setDonorActive(id: string, active: boolean) {
  const supabase = await supabaseServer();
  const { error } = await supabase.from('donors').update({ active }).eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}

// Campaigns ------------------------------------------------------------

export async function createCampaign(form: FormData) {
  const name = text(form, 'name');
  if (!name) throw new Error('A name is required');

  const yearText = text(form, 'year');
  let year: number | null = null;
  if (yearText) {
    const parsed = Number(yearText);
    if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2200) {
      throw new Error('That is not a year');
    }
    year = parsed;
  }

  const supabase = await supabaseServer();
  const { error } = await supabase.from('campaigns').insert({ name, year });
  if (error) {
    // 23505 is the unique index on name and year together.
    if (error.code === '23505') {
      throw new Error(`There is already a campaign called ${name}${year ? ` ${year}` : ''}`);
    }
    throw new Error(error.message);
  }
  refresh();
}

/**
 * Removing a campaign nobody has given to.
 *
 * Guarded here rather than left to the database. The foreign key is
 * "on delete set null", so deleting one that has gifts against it would
 * quietly refile them as General and a dinner's total would disappear with
 * no error to show for it. One nobody has given to is only a typo, and a
 * typo you can never delete is clutter for as long as the program runs.
 */
export async function deleteCampaign(id: string) {
  const supabase = await supabaseServer();
  const { data: given, error: lookup } = await supabase
    .from('donations')
    .select('id')
    .eq('campaign_id', id)
    .limit(1);
  if (lookup) throw new Error(lookup.message);
  if (given && given.length > 0) {
    throw new Error('Something has been given to it. Close it instead, which keeps every gift.');
  }
  const { error } = await supabase.from('campaigns').delete().eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}

export async function setCampaignActive(id: string, active: boolean) {
  const supabase = await supabaseServer();
  const { error } = await supabase.from('campaigns').update({ active }).eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}

// Donations ------------------------------------------------------------

export async function recordDonation(form: FormData) {
  const donor_id = text(form, 'donor_id');
  if (!donor_id) throw new Error('Choose who gave it');

  const amount_cents = parseDollars(text(form, 'amount'));
  if (amount_cents === null) throw new Error('That is not an amount');
  if (amount_cents <= 0) throw new Error('An amount has to be more than nothing');

  const supabase = await supabaseServer();
  const { error } = await supabase.from('donations').insert({
    donor_id,
    campaign_id: readCampaign(form),
    date: date(form, 'date'),
    amount_cents,
    method: readMethod(form),
    reference: optionalText(form, 'reference'),
    notes: optionalText(form, 'notes'),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function updateDonation(id: string, form: FormData) {
  const amount_cents = parseDollars(text(form, 'amount'));
  if (amount_cents === null) throw new Error('That is not an amount');
  if (amount_cents <= 0) throw new Error('An amount has to be more than nothing');

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('donations')
    .update({
      campaign_id: readCampaign(form),
      date: date(form, 'date'),
      amount_cents,
      method: readMethod(form),
      reference: optionalText(form, 'reference'),
      notes: optionalText(form, 'notes'),
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}

/**
 * For a gift entered twice or typed against the wrong donor. Deliberately not
 * offered as a sweep: one row, by id, from its own line.
 */
export async function deleteDonation(id: string) {
  const supabase = await supabaseServer();
  const { error } = await supabase.from('donations').delete().eq('id', id);
  if (error) throw new Error(error.message);
  refresh();
}
