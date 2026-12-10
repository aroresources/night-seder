-- 025_everybody_else_as_donors.sql
--
-- The men 024 left out: a donor record for everybody in the app.
-- Run 023 and 024 first. Paste this whole file into the Supabase SQL editor.
-- Safe to run again.
--
-- 024 took the current attendee lists. This takes the rest:
--   * 7 active men who are on no list at all
--   * 9 men who have left but are still on a list
--   * 1 man who is in neither of those — Yisroel Yehudah Petergorsky, who
--     has left AND is on no list. Included so that the rule is simply
--     "everybody in the app is a donor", which stays true as men come and go,
--     rather than one with a hole in it that nobody will remember next year.
--     Say the word and he comes back out; it is one line.
--
-- A man who has left is arguably the better ask, not the worse one: he knows
-- what the program is. Being inactive in the program does not make him
-- inactive as a donor — these rows are active, and he will appear in the
-- picker like anybody else.

insert into donors (person_id, first_name, last_name, email, phone, address)
select
  p.id,
  nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.middle_name, '')), ''),
  p.last_name,
  p.email,
  p.phone,
  p.address
from people p
where not exists (select 1 from donors d where d.person_id = p.id)
  and not exists (select 1 from donors d where lower(d.name) = lower(p.name));

-- Anybody typed in by hand who turns out to be one of the men is tied to him
-- now rather than left as a stranger sitting beside him.
update donors d
set person_id = p.id
from people p
where d.person_id is null
  and lower(d.name) = lower(p.name)
  and not exists (select 1 from donors other where other.person_id = p.id);

-- "in the app but not a donor" should be 0.
select
  (select count(*) from donors) as "donors now",
  (select count(*) from donors where person_id is not null) as "linked to a man",
  (select count(*) from people) as "men in the app",
  (select count(*) from people p
    where not exists (select 1 from donors d where d.person_id = p.id)
  ) as "in the app but not a donor";
