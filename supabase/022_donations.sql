-- 022_donations.sql
--
-- Donations: the donors, what they gave, and what they gave it for.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run more than once.
--
-- PURELY ADDITIVE. Three new tables and nothing else: no existing table is
-- altered and no existing row is touched, so running this changes nothing
-- anybody can see until the donations screens are deployed. That is on
-- purpose — the screens are on a branch and are not live yet.
--
-- Donors are their own population. A man who learns here may also give, but
-- he is a separate row: the lists, the reports and the receipts are about
-- different people doing different things, and tying them together would mean
-- every new donor had to be invented as a member of the program first.

create table if not exists donors (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  -- Same shape as people: the surname is the part that has to be there, and
  -- the list is ordered by it. An organisation — a family foundation, a fund —
  -- goes in last_name on its own, which files it where you would look for it.
  first_name   text,
  last_name    text not null,
  name         text generated always as (
                 btrim(coalesce(nullif(btrim(first_name), '') || ' ', '') || btrim(last_name))
               ) stored,
  email        text,
  phone        text,
  -- One field rather than five. An address is written on an envelope or a
  -- receipt; it is never asked a question, so it needs no structure.
  address      text,
  notes        text,
  -- A donor is never deleted once he has given — see donations.donor_id.
  -- This is how one stops appearing in the pickers.
  active       boolean not null default true
);

create index if not exists donors_name_idx on donors (name);
create index if not exists donors_last_name_idx on donors (last_name);

-- What a gift was given FOR. Null on a donation means general.
create table if not exists campaigns (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null,
  -- Annual things come round again. "Dinner" 2026 and "Dinner" 2027 are two
  -- campaigns, not one, or a year's total means nothing.
  year       int,
  active     boolean not null default true,
  notes      text
);

-- coalesce rather than a plain unique: in Postgres two NULL years would count
-- as distinct, which would let "Dinner" with no year be added twice.
create unique index if not exists campaigns_name_year_idx
  on campaigns (lower(name), coalesce(year, -1));

create table if not exists donations (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  -- restrict, not cascade: deleting a donor must never quietly delete the
  -- record of money that actually arrived. Mark him inactive instead.
  donor_id     uuid not null references donors on delete restrict,
  -- set null, not cascade, for the same reason: losing the campaign must not
  -- lose the gift. It becomes a general donation.
  campaign_id  uuid references campaigns on delete set null,
  date         date not null,
  amount_cents int not null check (amount_cents > 0),
  method       text not null check (
                 method in ('credit_card', 'daf', 'zelle', 'check', 'cash', 'other')
               ),
  -- A cheque number, a processor's transaction id, a fund's grant number:
  -- whatever you would quote when this and the bank statement disagree.
  reference    text,
  notes        text
);

create index if not exists donations_date_idx on donations (date desc);
create index if not exists donations_donor_idx on donations (donor_id, date desc);
create index if not exists donations_campaign_idx on donations (campaign_id);

alter table donors    enable row level security;
alter table campaigns enable row level security;
alter table donations enable row level security;

drop policy if exists "authenticated full access" on donors;
create policy "authenticated full access" on donors    for all to authenticated using (true) with check (true);
drop policy if exists "authenticated full access" on campaigns;
create policy "authenticated full access" on campaigns for all to authenticated using (true) with check (true);
drop policy if exists "authenticated full access" on donations;
create policy "authenticated full access" on donations for all to authenticated using (true) with check (true);

-- Should read 0, 0, 0 on a first run.
select
  (select count(*) from donors)    as donors,
  (select count(*) from campaigns) as campaigns,
  (select count(*) from donations) as donations;
