import 'server-only';

import { today } from '@/lib/dates';
import type { CalendarDate } from '@/lib/dates';
import { resolveDonor, resolveDonors } from '@/lib/donations';
import type { DonorDetails } from '@/lib/donations';
import { compareByName } from '@/lib/names';
import { supabaseServer } from '@/lib/supabase/server';
import { BUCKET } from '@/lib/uploads';
import type {
  Attendance,
  AttendanceTable,
  Campaign,
  Correspondence,
  Donation,
  Donor,
  DafDayOff,
  Group,
  Message,
  MessageRecipient,
  PersonFile,
  Pair,
  PairMember,
  Payment,
  PaymentExclusion,
  PaymentPeriod,
  Person,
  Settings,
  Zman,
  ZmanDayOff,
} from '@/lib/types';

/** Any Supabase error here is a bug or an outage; neither is worth papering over. */
export function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error('No data returned');
  return result.data;
}

/**
 * Reads every row of a table, a page at a time.
 *
 * PostgREST caps how many rows one request may return, so a single select can
 * silently come back short. Paging advances by the number of rows actually
 * received, which is correct whatever the cap turns out to be.
 */
async function page<T>(
  fetchRange: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const CHUNK = 1000;
  const MAX = 200_000;
  const all: T[] = [];
  let from = 0;

  for (;;) {
    const { data, error } = await fetchRange(from, from + CHUNK - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length === 0 || all.length >= MAX) break;
    from += rows.length;
    if (rows.length < CHUNK) break;
  }

  return all;
}

export async function getSettings(): Promise<Settings> {
  const supabase = await supabaseServer();
  return unwrap(await supabase.from('settings').select('*').eq('id', 1).single());
}

/** Everyone, ordered by surname — the order every list in the app shows. */
export async function getPeople(): Promise<Person[]> {
  const supabase = await supabaseServer();
  const people = unwrap(await supabase.from('people').select('*'));
  // Sorted here rather than in SQL: "no surname sorts under the first name"
  // is a rule worth having in one tested place, not spread across queries.
  return people.sort(compareByName);
}

export async function getPerson(id: string): Promise<Person | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('people').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getZmanim(): Promise<Zman[]> {
  const supabase = await supabaseServer();
  return unwrap(await supabase.from('zmanim').select('*').order('start_date', { ascending: false }));
}

export async function getZman(id: string): Promise<Zman | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('zmanim').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** The zman whose range contains the date. If several overlap, the latest wins. */
export async function getZmanForDate(date: CalendarDate): Promise<Zman | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('zmanim')
    .select('*')
    .lte('start_date', date)
    .gte('end_date', date)
    .order('start_date', { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] ?? null;
}

/** The zman covering today, else the most recent one that has already started. */
export async function getCurrentZman(now: CalendarDate = today()): Promise<Zman | null> {
  const covering = await getZmanForDate(now);
  if (covering) return covering;

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('zmanim')
    .select('*')
    .lte('start_date', now)
    .order('start_date', { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] ?? null;
}

export async function getZmanDaysOff(zmanId: string): Promise<ZmanDayOff[]> {
  const supabase = await supabaseServer();
  return unwrap(
    await supabase.from('zman_days_off').select('*').eq('zman_id', zmanId).order('date'),
  );
}

/** Days off for one of the morning programs. */
export async function getMorningDaysOff(
  table: 'daf_days_off' | 'shachris_days_off',
): Promise<DafDayOff[]> {
  const supabase = await supabaseServer();
  return unwrap(await supabase.from(table).select('*').order('date', { ascending: false }));
}

export interface PairWithMembers extends Pair {
  members: PairMember[];
}

export async function getPairs(zmanId: string): Promise<PairWithMembers[]> {
  const supabase = await supabaseServer();
  const pairs = unwrap(
    await supabase.from('pairs').select('*').eq('zman_id', zmanId).order('sort_order'),
  );
  if (pairs.length === 0) return [];

  const members = unwrap(
    await supabase
      .from('pair_members')
      .select('*')
      .in(
        'pair_id',
        pairs.map((p) => p.id),
      ),
  );

  return pairs.map((pair) => ({
    ...pair,
    members: members.filter((m) => m.pair_id === pair.id),
  }));
}

/** Attendance rows for one date, for one program. */
export async function getAttendanceOn(
  table: AttendanceTable,
  date: CalendarDate,
): Promise<Attendance[]> {
  const supabase = await supabaseServer();
  return unwrap(await supabase.from(table).select('*').eq('date', date));
}

/** Every attendance row for a program, optionally bounded by date. */
export async function getAllAttendance(
  table: AttendanceTable,
  range?: { start: CalendarDate; end: CalendarDate },
): Promise<Attendance[]> {
  const supabase = await supabaseServer();
  return page<Attendance>((from, to) => {
    let query = supabase.from(table).select('*');
    if (range) query = query.gte('date', range.start).lte('date', range.end);
    return query.order('date').range(from, to);
  });
}

// Groups -----------------------------------------------------------------

export async function getGroups(): Promise<Group[]> {
  const supabase = await supabaseServer();
  return unwrap(await supabase.from('groups').select('*').order('name'));
}

/** Every membership, in one query. Person id -> the groups he is in. */
export async function getGroupMembership(): Promise<Map<string, string[]>> {
  const supabase = await supabaseServer();
  const rows = unwrap(await supabase.from('person_groups').select('*'));

  const byPerson = new Map<string, string[]>();
  for (const row of rows) {
    const existing = byPerson.get(row.person_id);
    if (existing) existing.push(row.group_id);
    else byPerson.set(row.person_id, [row.group_id]);
  }
  return byPerson;
}

// Messages ---------------------------------------------------------------

export interface MessageSummary {
  message: Message;
  sent: number;
  failed: number;
  skipped: number;
}

/** Sent messages, newest first, with how each one went. */
export async function getMessages(): Promise<MessageSummary[]> {
  const supabase = await supabaseServer();
  const messages = unwrap(
    await supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(50),
  );
  if (messages.length === 0) return [];

  const rows = unwrap(
    await supabase
      .from('message_recipients')
      .select('*')
      .in(
        'message_id',
        messages.map((m) => m.id),
      ),
  );

  return messages.map((message) => {
    const mine = rows.filter((row) => row.message_id === message.id);
    return {
      message,
      sent: mine.filter((r) => r.status === 'sent').length,
      failed: mine.filter((r) => r.status === 'failed').length,
      skipped: mine.filter((r) => r.status === 'skipped').length,
    };
  });
}

/** One message with what happened to each man it was sent to. */
export async function getMessage(
  id: string,
): Promise<{ message: Message; recipients: MessageRecipient[] } | null> {
  const supabase = await supabaseServer();
  const { data: message, error } = await supabase
    .from('messages')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!message) return null;

  const recipients = unwrap(
    await supabase.from('message_recipients').select('*').eq('message_id', id),
  );
  return { message, recipients };
}

// Payments ---------------------------------------------------------------

export async function getPaymentPeriods(): Promise<PaymentPeriod[]> {
  const supabase = await supabaseServer();
  return unwrap(
    await supabase.from('payment_periods').select('*').order('start_date', { ascending: false }),
  );
}

export async function getPaymentPeriod(id: string): Promise<PaymentPeriod | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('payment_periods')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Every payment, or just one period's. Newest first. */
export async function getPayments(periodId?: string): Promise<Payment[]> {
  const supabase = await supabaseServer();
  return page<Payment>((from, to) => {
    let query = supabase.from('payments').select('*');
    if (periodId) query = query.eq('period_id', periodId);
    return query.order('date_paid', { ascending: false }).range(from, to);
  });
}

/**
 * The men left out of one period, or of every one. Usually none.
 *
 * A database that has not had 027 run yet answers that the table does not
 * exist. That is read as "nobody is left out", so the payments screens keep
 * working between the code landing and the migration being run — which are
 * two separate moments here, and the screens were in daily use before this
 * table existed at all.
 */
export async function getPaymentExclusions(periodId?: string): Promise<PaymentExclusion[]> {
  const supabase = await supabaseServer();
  const query = supabase.from('payment_exclusions').select('*');
  const { data, error } = await (periodId ? query.eq('period_id', periodId) : query);

  // 42P01 is Postgres for an undefined table; PGRST205 is PostgREST failing
  // to find it in its schema cache, which is what actually comes back.
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function getCorrespondence(personId?: string): Promise<Correspondence[]> {
  const supabase = await supabaseServer();
  return page<Correspondence>((from, to) => {
    let query = supabase.from('correspondence').select('*');
    if (personId) query = query.eq('person_id', personId);
    return query.order('date', { ascending: false }).order('created_at', { ascending: false }).range(from, to);
  });
}

/** The files kept against a person, newest first. */
export async function getPersonFiles(personId: string): Promise<PersonFile[]> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('person_files')
    .select('*')
    .eq('person_id', personId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * A link to a private object that stops working after an hour.
 *
 * The bucket serves nothing without one, so a resume cannot be forwarded on
 * as a URL and still open tomorrow. Returns null rather than throwing: a
 * missing file should leave the rest of his page standing.
 */
export async function signedUrl(path: string, seconds = 3600): Promise<string | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

// Donations ------------------------------------------------------------

/**
 * Everybody who has ever given, inactive ones included: his gifts are still
 * his, and a report over last year must still be able to name him.
 */
export async function getDonors(): Promise<DonorDetails[]> {
  const supabase = await supabaseServer();
  const [donors, people] = await Promise.all([
    supabase.from('donors').select('*'),
    getPeople(),
  ]);
  // Resolved against the men first, so a donor who is one of them is listed
  // under the name his person record gives him. Ordered by surname after
  // that, with an organisation filed under its own name because that is
  // where somebody would look for it.
  return resolveDonors(unwrap(donors), people);
}

/**
 * One donor, both ways: the row as stored, for the form that edits it, and
 * the same donor resolved against his person record, for everything that
 * shows him.
 */
export async function getDonorDetail(
  id: string,
): Promise<{ donor: Donor; details: DonorDetails; person: Person | null } | null> {
  const donor = await getDonor(id);
  if (!donor) return null;
  const person = donor.person_id ? await getPerson(donor.person_id) : null;
  return { donor, details: resolveDonor(donor, person), person };
}

/** The donor record of one of the men, if he has one. */
export async function getDonorForPerson(personId: string): Promise<Donor | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('donors')
    .select('*')
    .eq('person_id', personId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getDonor(id: string): Promise<Donor | null> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('donors').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getCampaigns(): Promise<Campaign[]> {
  const supabase = await supabaseServer();
  const campaigns = unwrap(await supabase.from('campaigns').select('*'));
  // Newest year first, then by name: this year's dinner is the one being
  // asked about, last year's is history.
  return campaigns.sort(
    (first, second) => (second.year ?? 0) - (first.year ?? 0) || first.name.localeCompare(second.name),
  );
}

/**
 * Every donation, newest first, or one donor's.
 *
 * Paged like the other reads, so a year of giving cannot come back silently
 * short of what is really there.
 */
export async function getDonations(donorId?: string): Promise<Donation[]> {
  const supabase = await supabaseServer();
  return page<Donation>((from, to) => {
    let query = supabase.from('donations').select('*');
    if (donorId) query = query.eq('donor_id', donorId);
    return query.order('date', { ascending: false }).range(from, to);
  });
}
