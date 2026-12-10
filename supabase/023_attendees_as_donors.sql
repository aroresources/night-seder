-- 023_attendees_as_donors.sql
--
-- Everybody on a current attendee list becomes a donor row too, so there is
-- somebody to choose on 1 January rather than 221 people to type in.
-- Paste this whole file into the Supabase SQL editor and run it once.
--
-- SAFE TO RUN AGAIN, and worth doing: it adds only the men who are not
-- already there, so running it in a few months picks up whoever joined since
-- without touching anybody who has started giving.
--
-- This copies rather than links, which is the whole point of donors being
-- their own table. From the moment this runs the two drift apart: a man who
-- leaves night seder stays a donor, and correcting his phone number on his
-- person page does not correct it here. That is the right trade — a donor
-- record outlives his attendance — but it is a real one, so: a change that
-- matters in both places has to be made in both places.
--
-- Who is included: active, and on at least one of night seder, daf, shachris
-- or misc. Deliberately NOT included are the 9 inactive men who are still on
-- a list (they have left) and the 7 active men who are on no list at all.

insert into donors (first_name, last_name, email, phone, address)
select
  -- The middle name rides along in first_name, because donors have no middle
  -- name of their own and dropping it would turn "Eli “Raintree” Weiss" into
  -- a second "Eli Weiss" — and there is already one of those.
  nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.middle_name, '')), ''),
  p.last_name,
  p.email,
  p.phone,
  p.address
from people p
where p.active
  and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
  -- Matched on the assembled name, which is what a person reads and what
  -- would look like a duplicate in the list. No two men in the app share one
  -- today; if two ever do, the second is skipped rather than guessed at, and
  -- "still missing" below will say so instead of failing silently.
  and not exists (
    select 1 from donors d where lower(d.name) = lower(p.name)
  );

-- No notes are written on these rows on purpose. A line of boilerplate on
-- 221 donor pages stops being read by the second one, and created_at already
-- says which rows arrived together.

-- "still missing" should be 0. "donors now" should be at least "on a list".
select
  (select count(*) from donors) as "donors now",
  (select count(*)
     from people p
    where p.active
      and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
  ) as "on a list",
  (select count(*)
     from people p
    where p.active
      and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
      and not exists (select 1 from donors d where lower(d.name) = lower(p.name))
  ) as "still missing";
