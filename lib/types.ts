/**
 * Row types for the tables in `supabase/001_schema.sql`, plus the `Database`
 * shape that gives every Supabase query its result type.
 *
 * Hand-written rather than generated, so it stays readable and reviewable.
 * If you add a numbered migration, mirror it here.
 */

import type { CalendarDate } from './dates.ts';

/** Null means nobody has said yet, which is not the same as single. */
export type MaritalStatus = 'single' | 'married' | 'divorced';

export const MARITAL_STATUSES: { value: '' | MaritalStatus; label: string }[] = [
  { value: '', label: 'Not said' },
  { value: 'single', label: 'Single' },
  { value: 'married', label: 'Married' },
  { value: 'divorced', label: 'Divorced' },
];

export function maritalLabel(status: MaritalStatus): string {
  return MARITAL_STATUSES.find((s) => s.value === status)?.label ?? status;
}

export type Role = 'yeshiva' | 'working';

export type Channel = 'call' | 'text' | 'whatsapp' | 'email' | 'in_person';

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'text', label: 'Text' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'in_person', label: 'In person' },
];

export function channelLabel(channel: Channel): string {
  return CHANNELS.find((c) => c.value === channel)?.label ?? channel;
}

export type Person = {
  id: string;
  created_at: string;
  /** Optional: the surname is the part that must be there. */
  first_name: string | null;
  middle_name: string | null;
  last_name: string;
  /**
   * The three parts joined up. The database generates this, so it can never
   * drift from them — never write to it.
   */
  name: string;
  role: Role;
  phone: string | null;
  email: string | null;
  address: string | null;
  marital_status: MaritalStatus | null;
  /** What he does for a living. */
  job: string | null;
  /** Who he learns under. */
  rebbe: string | null;
  /** What he is looking for in a shidduch, in his own words. */
  looking_for: string | null;
  /** Where his photo sits in the bucket. Never a URL: those expire. */
  photo_path: string | null;
  /** He replied STOP. Set by the app when Twilio says so; never guessed. */
  sms_opt_out: boolean;
  /**
   * He has agreed to be texted. Having his number is not permission: most of
   * the chabura would rather have WhatsApp.
   */
  sms_opt_in: boolean;
  /** When he agreed. Kept by a database trigger, never written by hand. */
  sms_opt_in_at: string | null;
  birthday: CalendarDate | null;
  notes: string | null;
  active: boolean;
  in_night_seder: boolean;
  in_daf: boolean;
  in_shachris: boolean;
  /**
   * On the Misc list: he turns up sometimes and is welcome, but he is not
   * expected, so he is never marked down for a morning he missed.
   */
  in_misc: boolean;
  start_date: CalendarDate;
  end_date: CalendarDate | null;
  track_contact: boolean;
  snoozed_until: CalendarDate | null;
  /** Some of the men are paid; this is the checkbox on his page. */
  gets_paid: boolean;
  /**
   * The day he stopped being paid, stamped by the database when the tick
   * comes off. Null while he is still paid.
   *
   * It is what keeps him on the months he was owed for after the tick is
   * taken off: a period that starts on or before this date still lists him.
   */
  paid_until: CalendarDate | null;
  /** What he usually gets for a month. A single payment can be more or less. */
  monthly_amount_cents: number | null;
  /**
   * How he is usually paid, which prefills the method when a payment is
   * recorded. Null means nobody has said, not cash.
   */
  usual_payment_method: PaymentMethod | null;
  /**
   * A standing note about paying him — pays his brother, holds it until after
   * Pesach — shown on the Payments screen as the money is entered. Not a note
   * about one payment; those live on the payment itself.
   */
  payment_note: string | null;
};

export type Zman = {
  id: string;
  created_at: string;
  name: string;
  start_date: CalendarDate;
  end_date: CalendarDate;
  off_weekdays: number[];
};

export type ZmanDayOff = {
  id: string;
  created_at: string;
  zman_id: string;
  date: CalendarDate;
  reason: string | null;
};

export type Pair = {
  id: string;
  created_at: string;
  zman_id: string;
  label: string | null;
  sort_order: number;
};

export type PairMember = {
  id: string;
  created_at: string;
  pair_id: string;
  person_id: string;
};

export type Attendance = {
  id: string;
  created_at: string;
  date: CalendarDate;
  person_id: string;
};

export type DafDayOff = {
  id: string;
  created_at: string;
  date: CalendarDate;
  reason: string | null;
};

export type Correspondence = {
  id: string;
  created_at: string;
  person_id: string;
  date: CalendarDate;
  channel: Channel;
  note: string | null;
  follow_up_date: CalendarDate | null;
};

/**
 * A label for the men learning a particular topic. Only a tag and a filter:
 * groups never affect pairs, schedules or who is expected at a session.
 */
export type Group = {
  id: string;
  created_at: string;
  name: string;
};

export type PersonGroup = {
  id: string;
  created_at: string;
  person_id: string;
  group_id: string;
};

/** One broadcast: the words, sent once to many. */
export type Message = {
  id: string;
  created_at: string;
  body: string;
  audience: string | null;
};

export type MessageRecipient = {
  id: string;
  created_at: string;
  message_id: string;
  /** Exactly one of these is set: a man, or a number with no name. */
  person_id: string | null;
  signup_id: string | null;
  phone: string | null;
  status: 'sent' | 'failed' | 'skipped';
  error: string | null;
};

export type PaymentMethod = 'cash' | 'check' | 'zelle' | 'transfer' | 'other';

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'check', label: 'Check' },
  { value: 'zelle', label: 'Zelle' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'other', label: 'Other' },
];

export function paymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;
}

/**
 * A file kept against a person — a shidduch resume, usually. The row records
 * what it is; the file itself sits in the private `person-files` bucket.
 */
export type PersonFile = {
  id: string;
  created_at: string;
  person_id: string;
  /** The object's path inside the bucket. */
  path: string;
  /** What it was called when it was uploaded. */
  name: string;
  content_type: string | null;
  size_bytes: number | null;
};

/**
 * Someone who filled in the public form at /texts.
 *
 * It is a request, not a consent flag: it has to be matched to a man in the
 * app before he is ticked for texts.
 */
export type SmsSignup = {
  id: string;
  created_at: string;
  first_name: string | null;
  last_name: string;
  phone: string;
  /** The exact words he agreed to. */
  consent_text: string;
  handled_at: string | null;
  person_id: string | null;
  /** Getting texts in his own right, without being matched to a man. */
  subscribed: boolean;
  /** Stamped by the database, so it is true however the row was changed. */
  subscribed_at: string | null;
  /** He texted STOP. Not the same as never having started. */
  opted_out: boolean;
};

/** Usually a Jewish month. Added by hand; `start_date` orders and names it. */
export type PaymentPeriod = {
  id: string;
  created_at: string;
  name: string;
  start_date: CalendarDate;
  /** The last day of the period, included in it. Never before the start. */
  end_date: CalendarDate;
  note: string | null;
};

export type Payment = {
  id: string;
  created_at: string;
  period_id: string;
  person_id: string;
  amount_cents: number;
  date_paid: CalendarDate;
  method: PaymentMethod;
  note: string | null;
};

/**
 * How a gift arrived.
 *
 * Separate from PaymentMethod on purpose: money going out and money coming in
 * do not arrive the same ways, and sharing one list would mean offering
 * "donor-advised fund" when paying a man his stipend.
 */
export type DonationMethod = 'credit_card' | 'daf' | 'zelle' | 'check' | 'cash' | 'other';

export const DONATION_METHODS: { value: DonationMethod; label: string }[] = [
  { value: 'credit_card', label: 'Credit card' },
  { value: 'daf', label: 'Donor-advised fund' },
  { value: 'zelle', label: 'Zelle' },
  { value: 'check', label: 'Check' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

export function donationMethodLabel(method: DonationMethod): string {
  return DONATION_METHODS.find((m) => m.value === method)?.label ?? method;
}

/**
 * Somebody who gives. A separate population from Person: a man who learns
 * here and also gives is two rows, because the two lists are about different
 * things and a donor should never have to be invented as a member first.
 */
export type Donor = {
  id: string;
  created_at: string;
  /**
   * Set when this donor is one of the men in the program.
   *
   * His name and contact details are then shown from his person record, so
   * they are corrected in one place. The columns below stay as a fallback for
   * if he is ever deleted — giving history must not lose whose it was.
   */
  person_id: string | null;
  /** Optional, as with a person: the surname is what must be there. */
  first_name: string | null;
  /** An organisation goes here on its own — a fund has no given name. */
  last_name: string;
  /** Generated by the database from the two parts. Never write to it. */
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  /** Set false to take him out of the pickers. He is never deleted. */
  active: boolean;
};

/** What a gift was given for. A campaign with no year is an ongoing one. */
export type Campaign = {
  id: string;
  created_at: string;
  name: string;
  year: number | null;
  active: boolean;
  notes: string | null;
};

export type Donation = {
  id: string;
  created_at: string;
  donor_id: string;
  /** Null means general — given to the mosdos, not to anything in particular. */
  campaign_id: string | null;
  date: CalendarDate;
  amount_cents: number;
  method: DonationMethod;
  /** Cheque number, transaction id, grant number. */
  reference: string | null;
  notes: string | null;
};

export type Settings = {
  id: number;
  created_at: string;
  night_absence_threshold: number;
  daf_absence_threshold: number;
  shachris_absence_threshold: number;
};

/**
 * `id` and `created_at` always have defaults, so they are never required on an
 * insert; `Required` names the columns that have no default, and `Generated`
 * names the ones the database computes, which cannot be written at all.
 */
type TableDef<
  Row extends object,
  Required extends keyof Row,
  Generated extends keyof Row = never,
> = {
  Row: Row;
  Insert: Partial<Omit<Row, 'id' | 'created_at' | Generated>> & Pick<Row, Required>;
  Update: Partial<Omit<Row, 'id' | 'created_at' | Generated>>;
  Relationships: [];
};

/**
 * One man left out of one payment period: the exception to `gets_paid`,
 * which is the standing arrangement.
 */
export type PaymentExclusion = {
  id: string;
  created_at: string;
  period_id: string;
  person_id: string;
};

export type Database = {
  public: {
    Tables: {
      people: TableDef<Person, 'last_name' | 'role', 'name'>;
      zmanim: TableDef<Zman, 'name' | 'start_date' | 'end_date'>;
      zman_days_off: TableDef<ZmanDayOff, 'zman_id' | 'date'>;
      pairs: TableDef<Pair, 'zman_id'>;
      pair_members: TableDef<PairMember, 'pair_id' | 'person_id'>;
      night_attendance: TableDef<Attendance, 'date' | 'person_id'>;
      daf_attendance: TableDef<Attendance, 'date' | 'person_id'>;
      shachris_attendance: TableDef<Attendance, 'date' | 'person_id'>;
      misc_attendance: TableDef<Attendance, 'date' | 'person_id'>;
      daf_days_off: TableDef<DafDayOff, 'date'>;
      shachris_days_off: TableDef<DafDayOff, 'date'>;
      correspondence: TableDef<Correspondence, 'person_id' | 'channel'>;
      groups: TableDef<Group, 'name'>;
      messages: TableDef<Message, 'body'>;
      message_recipients: TableDef<MessageRecipient, 'message_id' | 'status'>;
      person_groups: TableDef<PersonGroup, 'person_id' | 'group_id'>;
      person_files: TableDef<PersonFile, 'person_id' | 'path' | 'name'>;
      sms_signups: TableDef<SmsSignup, 'last_name' | 'phone' | 'consent_text'>;
      payment_periods: TableDef<PaymentPeriod, 'name' | 'start_date' | 'end_date'>;
      payments: TableDef<Payment, 'period_id' | 'person_id' | 'amount_cents' | 'method'>;
      payment_exclusions: TableDef<PaymentExclusion, 'period_id' | 'person_id'>;
      donors: TableDef<Donor, 'last_name', 'name'>;

      campaigns: TableDef<Campaign, 'name'>;
      donations: TableDef<Donation, 'donor_id' | 'date' | 'amount_cents' | 'method'>;
      settings: TableDef<Settings, 'id'>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

/** The attendance tables share a shape; this names which one to write to. */
export type AttendanceTable =
  | 'night_attendance'
  | 'daf_attendance'
  | 'shachris_attendance'
  | 'misc_attendance';

/** What sits behind the Morning tab. */
export type MorningProgram = 'daf' | 'shachris' | 'misc';

export const MORNING_PROGRAMS: {
  value: MorningProgram;
  label: string;
  table: 'daf_attendance' | 'shachris_attendance' | 'misc_attendance';
  /** Null when nothing is scheduled, so no day can be a day off. */
  daysOffTable: 'daf_days_off' | 'shachris_days_off' | null;
  flag: 'in_daf' | 'in_shachris' | 'in_misc';
  /** Null when missing it is never chased. */
  threshold: 'daf_absence_threshold' | 'shachris_absence_threshold' | null;
}[] = [
  {
    value: 'daf',
    label: 'Daf',
    table: 'daf_attendance',
    daysOffTable: 'daf_days_off',
    flag: 'in_daf',
    threshold: 'daf_absence_threshold',
  },
  {
    value: 'shachris',
    label: 'Shachris',
    table: 'shachris_attendance',
    daysOffTable: 'shachris_days_off',
    flag: 'in_shachris',
    threshold: 'shachris_absence_threshold',
  },
  // Marked, never missed: the men who turn up now and again without being on
  // anybody's list. Nothing is scheduled, so there is no day off and no
  // absence to chase — only a record of the mornings he did come.
  {
    value: 'misc',
    label: 'Misc',
    table: 'misc_attendance',
    daysOffTable: null,
    flag: 'in_misc',
    threshold: null,
  },
];

export function morningProgram(value: string | undefined): (typeof MORNING_PROGRAMS)[number] {
  return MORNING_PROGRAMS.find((p) => p.value === value) ?? MORNING_PROGRAMS[0];
}
