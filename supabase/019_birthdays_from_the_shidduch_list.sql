-- 019_birthdays_from_the_shidduch_list.sql
--
-- Night Seder — birthdays off the shidduch spreadsheet of 2026-12-02.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run more than once.
--
-- 16 men, matched out of a list of 119 by phone number first and by name
-- only where the two agreed. Five men on the list already had a birthday
-- here and it matched to the day: that agreement is the evidence the
-- matching is sound, and it is why the rest are trusted.
--
-- Only exact dates are here. Five men whose date the list itself marks
-- approximate -- the first of a month or of a year -- are left out on
-- purpose: Chesky Friedman, Moshe Benjamin, Moshe Sokol, Yitzchok Lieber
-- and Yoel Buchbinder. A guess on a man's page stops looking like a guess
-- within a week.
--
-- Two men already had a birthday that DISAGREED with the list and are left
-- alone as well: Avromi Epstein (here 1998-11-04, list 1998-05-01, which
-- the list itself marks approximate) and Yehudah Lichtenstein (here
-- 2000-12-17, list 2000-12-01, a suspiciously round date). What somebody
-- typed on a man's own page beats a bulk import. Only an empty birthday is
-- filled, for the same reason, so running this again changes nothing.
--
-- The last statements print what changed. Read them before closing the tab.

create temporary table incoming (name text, birthday date) on commit drop;

insert into incoming (name, birthday) values
  ('Ahron Kozlowitz', '1992-04-25'),
  ('Ahron Manevich', '2000-06-22'),
  ('Avi Halpren', '1987-03-19'),
  ('Moshe Freidman', '2001-10-09'),
  ('Moshe Montrose', '2000-03-04'),
  ('Moshe Nussbaum', '1996-02-23'),
  ('Natan Heini', '1994-11-09'),
  ('Noach Frank', '2001-02-12'),
  ('Shimshi Kronglass', '1998-01-16'),
  ('Shloimi Zlotnick', '1993-02-07'),
  ('Shmuel Matzliach', '1998-11-08'),
  ('Tuli Fine', '2002-10-14'),
  ('Uriel Heini', '1999-05-31'),
  ('Yitzchok Nussbaum', '1993-09-21'),
  ('Yosef Rubinfeld', '1994-12-19'),
  ('Yossi Meisner', '1990-02-01');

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
    as "still without";
