-- 024_attendees_as_donors.sql
--
-- Everybody on a current attendee list becomes a donor row too, so there is
-- somebody to choose on 1 January rather than 221 people to type in.
-- Run 023 first — this sets the link it adds.
-- Paste this whole file into the Supabase SQL editor and run it once.
--
-- SAFE TO RUN AGAIN, and worth doing: it adds only the men who are not
-- already there, so running it in a few months picks up whoever joined since
-- without touching anybody who has started giving.
--
-- Each row is LINKED to the man it came from, so his name and contact details
-- are shown from his person record and only have to be corrected in one
-- place. The name and phone written onto the donor row here are a fallback,
-- used if he is ever deleted from people — giving history should never lose
-- whose it was.
--
-- Who is included: active, and on at least one of night seder, daf, shachris
-- or misc. Deliberately NOT included are the inactive men still on a list
-- (they have left) and the active men who are on no list at all.

insert into donors (person_id, first_name, last_name, email, phone, address)
select
  p.id,
  -- The middle name rides along in first_name: donors have no middle name of
  -- their own, and dropping it would turn "Eli “Raintree” Weiss" into a
  -- second "Eli Weiss" — and there is already one of those.
  nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.middle_name, '')), ''),
  p.last_name,
  p.email,
  p.phone,
  p.address
from people p
where p.active
  and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
  -- Not already linked, and not already sitting there under his own name
  -- from before the link existed.
  and not exists (select 1 from donors d where d.person_id = p.id)
  and not exists (select 1 from donors d where lower(d.name) = lower(p.name));

-- A donor added by hand before this ran, with the same name as a man on a
-- list, is tied to him now rather than left as a stranger beside him.
update donors d
set person_id = p.id
from people p
where d.person_id is null
  and lower(d.name) = lower(p.name)
  and p.active
  and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
  and not exists (select 1 from donors other where other.person_id = p.id);

-- No notes are written on these rows on purpose. A line of boilerplate on
-- 221 donor pages stops being read by the second one, and created_at already
-- says which rows arrived together.

-- "still missing" should be 0. "donors now" should be at least "on a list".
select
  (select count(*) from donors) as "donors now",
  (select count(*) from donors where person_id is not null) as "linked to a man",
  (select count(*)
     from people p
    where p.active
      and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
  ) as "on a list",
  (select count(*)
     from people p
    where p.active
      and (p.in_night_seder or p.in_daf or p.in_shachris or p.in_misc)
      and not exists (select 1 from donors d where d.person_id = p.id)
  ) as "still missing";
