'use server';

import { revalidatePath } from 'next/cache';

import { isCalendarDate } from '@/lib/dates';
import { supabaseServer } from '@/lib/supabase/server';
import type { AttendanceTable } from '@/lib/types';

const TABLES: AttendanceTable[] = [
  'night_attendance',
  'daf_attendance',
  'shachris_attendance',
  'misc_attendance',
];

/**
 * Mark a whole list of men present on one date.
 *
 * It only ever adds. A list of who came is not evidence that anybody else
 * stayed home — it may be partial, and somebody may have walked in after it
 * was written — so nobody is ever unmarked here.
 *
 * Anyone already marked is left alone rather than erroring the batch: the
 * unique index on (date, person_id) is what makes marking a man twice a
 * no-op instead of two rows.
 *
 * The table name arrives from the browser, so it is checked against the four
 * that exist rather than being trusted into a query.
 */
export async function markManyPresent(
  table: AttendanceTable,
  date: string,
  personIds: string[],
): Promise<number> {
  if (!TABLES.includes(table)) throw new Error('Unknown list');
  if (!isCalendarDate(date)) throw new Error('That is not a date');

  const ids = [...new Set(personIds)].filter(Boolean);
  if (ids.length === 0) return 0;

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from(table)
    .upsert(
      ids.map((person_id) => ({ date, person_id })),
      { onConflict: 'date,person_id', ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);

  // The board, the reports and every streak on them.
  revalidatePath('/', 'layout');
  return ids.length;
}
