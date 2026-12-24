-- Leaving one man out of one payment period.
--
-- "Gets paid" on his person page is the standing arrangement. This is the
-- exception to it: he is not being paid for this period in particular — away
-- for the month, paid up in advance, whatever the reason — without touching
-- the arrangement itself or any other period.
--
-- A row here says only "not this one". It carries no amount, because nothing
-- was paid; an amount of zero would otherwise turn up in totals as money.

create table if not exists payment_exclusions (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  period_id  uuid not null references payment_periods on delete cascade,
  person_id  uuid not null references people on delete cascade,
  -- One man, one exception, per period.
  unique (period_id, person_id)
);

create index if not exists payment_exclusions_period_idx
  on payment_exclusions (period_id);

alter table payment_exclusions enable row level security;

drop policy if exists "authenticated full access" on payment_exclusions;
create policy "authenticated full access" on payment_exclusions
  for all to authenticated using (true) with check (true);

select
  (select count(*) from payment_exclusions) as "exclusions so far",
  (select count(*) from payment_periods) as "periods";
