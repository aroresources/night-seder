-- 019_birthdays_from_the_shidduch_list.sql
--
-- Night Seder — birthdays off the shidduch spreadsheet of 2026-12-02.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run more than once.
--
-- 21 men, matched out of a list of 119 by phone number first and by name
-- only where the two agreed. Five men on the list already had a birthday
-- here and it matched to the day: that agreement is the evidence the
-- matching is sound, and it is why the rest are trusted.
--
-- Two men already had a birthday that DISAGREED with the list and are left
-- alone on purpose: Avromi Epstein (here 1998-11-04, list 1998-05-01, which
-- the list itself marks approximate) and Yehudah Lichtenstein (here
-- 2000-12-17, list 2000-12-01, a suspiciously round date). What somebody
-- typed on a man's own page beats a bulk import. Only an empty birthday is
-- filled, for the same reason, so running this again changes nothing.
--
-- 5 of these dates are marked approximate in the list and look it — the
-- first of a month or of a year. They are loaded anyway, because the age is
-- what the Shidduchim list is for and the year is right, but the guess is
-- written into his notes as well, where it can be seen. A date that reads
-- "1 Jan" on his page with nothing to say otherwise is a date somebody will
-- later take for fact.
--
-- The last statements print what changed. Read them before closing the tab.

create temporary table incoming (name text, birthday date, approximate boolean) on commit drop;

insert into incoming (name, birthday, approximate) values
  ('Ahron Kozlowitz', '1992-04-25', false),
  ('Ahron Manevich', '2000-06-22', false),
  ('Avi Halpren', '1987-03-19', false),
  ('Chesky Friedman', '1998-01-01', true),
  ('Moshe Benjamin', '2000-01-01', true),
  ('Moshe Freidman', '2001-10-09', false),
  ('Moshe Montrose', '2000-03-04', false),
  ('Moshe Nussbaum', '1996-02-23', false),
  ('Moshe Sokol', '1999-01-01', true),
  ('Natan Heini', '1994-11-09', false),
  ('Noach Frank', '2001-02-12', false),
  ('Shimshi Kronglass', '1998-01-16', false),
  ('Shloimi Zlotnick', '1993-02-07', false),
  ('Shmuel Matzliach', '1998-11-08', false),
  ('Tuli Fine', '2002-10-14', false),
  ('Uriel Heini', '1999-05-31', false),
  ('Yitzchok Lieber', '2000-01-01', true),
  ('Yitzchok Nussbaum', '1993-09-21', false),
  ('Yoel Buchbinder', '1999-05-01', true),
  ('Yosef Rubinfeld', '1994-12-19', false),
  ('Yossi Meisner', '1990-02-01', false);

-- A name that is not unique here would quietly set the wrong man's birthday,
-- so stop rather than guess.
do $$
declare clashes text;
begin
  select string_agg(i.name, ', ') into clashes
  from incoming i join people p on p.name = i.name
  group by i.name having count(*) > 1;

  if clashes is not null then
    raise exception 'More than one person is called: %. Fix those names first.', clashes;
  end if;
end $$;

-- The note goes on first, while it can still tell which birthdays were empty.
update people p
set notes = case
      when p.notes is null or btrim(p.notes) = '' then 'Birthday is approximate: only the year is reliable (shidduch list, Dec 2026).'
      else p.notes || chr(10) || 'Birthday is approximate: only the year is reliable (shidduch list, Dec 2026).'
    end
from incoming i
where p.name = i.name
  and i.approximate
  and p.birthday is null
  and coalesce(p.notes, '') not like '%Birthday is approximate%';

update people p
set birthday = i.birthday
from incoming i
where p.name = i.name
  and p.birthday is null
returning p.name, p.birthday;

select
  (select count(*) from people where in_night_seder and active)
    as "night seder men",
  (select count(*) from people where in_night_seder and active and birthday is not null)
    as "with a birthday",
  (select count(*) from people where in_night_seder and active and birthday is null)
    as "still without",
  (select count(*) from people where notes like '%Birthday is approximate%')
    as "marked approximate";
