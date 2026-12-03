-- 021_birthdays_you_collected.sql
--
-- The birthdays Ari filled into birthdays-to-collect.xlsx, 2 December 2026.
-- Paste this whole file into the Supabase SQL editor and press Run.
-- Safe to run more than once.
--
-- 26 men who had no birthday on file, plus one correction.
--
-- No temporary table, after 020: three plain statements, nothing held
-- between them.
--
-- A man is matched by a LIKE pattern rather than by name so that Eli
-- "Raintree" Weiss can be found without putting curly quotes in this file.
-- Only his pattern has wildcards; every other one is his name exactly.
-- A pattern matching two men is skipped rather than guessed at, and the
-- count at the bottom will come up short if that happens.

-- 1. Fill the blanks. An existing birthday is never overwritten here.
update people p
set birthday = e.birthday
from (values
  ('Moshe Benjamin',          date '1998-09-15'),
  ('Nechemia Elezary',        date '1999-07-11'),
  ('Yanky Fish',              date '2000-08-15'),
  ('Avrohom Simcha Freidman', date '1994-05-04'),
  ('Chesky Friedman',         date '1997-05-19'),
  ('Shlomo Garfunkel',        date '2000-07-27'),
  ('Daniel Gastfreund',       date '1989-08-21'),
  ('Eliezer Gluck',           date '2001-03-04'),
  ('Leiby Grunfeld',          date '2000-10-24'),
  ('Yossi Jerusalem',         date '1999-03-27'),
  ('Ahron Katz',              date '2000-07-24'),
  ('Yosef Katz',              date '2005-07-27'),
  ('Eli Kramer',              date '1994-04-13'),
  ('Yitzchok Lieber',         date '1999-11-18'),
  ('Meir Marizon',            date '2005-01-21'),
  ('Mike Mizrahi',            date '2001-12-23'),
  ('Meir Peppard',            date '1996-02-06'),
  ('Menachem Rosenberg',      date '2002-06-06'),
  ('Chaim Rubin',             date '2003-05-09'),
  ('Yossi Shemano',           date '1998-11-06'),
  ('Yitz Smith',              date '2000-11-06'),
  ('Yakov Sobel',             date '1994-09-09'),
  ('Yaakov Trup',             date '2004-06-01'),
  ('Shaya Weisenfeld',        date '2004-06-24'),
  ('Chaim Weiss',             date '2010-01-09'),
  ('Eli %Raintree% Weiss',    date '2004-03-17')
) as e(pattern, birthday)
where p.name like e.pattern
  and p.birthday is null
  and (select count(*) from people q where q.name like e.pattern) = 1;

-- 2. One correction. 019 took 1 February off the shidduch list; Ari has the
--    16th. Guarded on the old value so it cannot overwrite anything newer.
update people
set birthday = date '1990-02-16'
where name = 'Yossi Meisner'
  and birthday = date '1990-02-01';

-- 3. Should read 61 and 74, and Meisner on 1990-02-16.
select
  count(*) filter (where birthday is not null) as "with a birthday",
  count(*) filter (where birthday is null)     as "still blank",
  (select birthday from people where name = 'Yossi Meisner') as "Meisner now"
from people
where active
  and (marital_status in ('single', 'divorced') or marital_status is null);
