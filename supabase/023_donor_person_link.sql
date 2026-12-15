-- 023_donor_person_link.sql
--
-- A donor may BE one of the men in the program. This records which.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run more than once.
--
-- Donors stay their own table — most of them will never be members, a donor
-- has to outlive his attendance, and the giver is not always the person
-- ("Kaufman Family Foundation", a wife's name on the cheque). But a donor who
-- IS a member should say so, or his phone number lives in two places and the
-- two start disagreeing the first time one is corrected.
--
-- When person_id is set, the app shows HIS name and contact details from the
-- person record and leaves the donor's own columns alone underneath. So:
--   * correcting his phone on his person page corrects it here too
--   * a man deleted from people falls back to the name stored on the donor
--     row, so giving history never loses whose it was
--   * a donor who is nobody in the program carries his own details, as before

alter table donors
  add column if not exists person_id uuid references people on delete set null;

-- One donor row per man. Partial, so the many donors who are nobody in the
-- program are not all colliding on a single NULL.
create unique index if not exists donors_person_idx
  on donors (person_id) where person_id is not null;

create index if not exists donors_person_lookup_idx on donors (person_id);

select
  (select count(*) from donors) as "donors",
  (select count(*) from donors where person_id is not null) as "linked to a man";
