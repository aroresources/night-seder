-- 020_take_the_guessed_birthdays_back_out.sql
--
-- Undoes part of 019. Paste this whole file into the Supabase SQL editor and
-- run it once. Safe to run more than once.
--
-- 019 loaded five birthdays that the shidduch list itself marks approximate
-- -- the first of a month or of a year, which is that spreadsheet's way of
-- saying it only knows the year -- and wrote a note on each man's page
-- saying so. The note was the wrong answer: it sits a long way below the
-- date on his page, and within a week nobody reads it. An empty birthday is
-- honest about what we do not know; "Jan 1, 1999" is not.
--
-- So: clear those five dates and take the note off again. The other sixteen
-- birthdays 019 loaded are exact and stay.
--
-- Each man's date is cleared only if it is STILL the guess 019 wrote. If a
-- real birthday has been typed on his page since, this leaves it alone.

create temporary table guessed (name text, birthday date) on commit drop;

insert into guessed (name, birthday) values
  ('Chesky Friedman', '1998-01-01'),
  ('Moshe Benjamin', '2000-01-01'),
  ('Moshe Sokol', '1999-01-01'),
  ('Yitzchok Lieber', '2000-01-01'),
  ('Yoel Buchbinder', '1999-05-01');

update people p
set birthday = null
from guessed g
where p.name = g.name
  and p.birthday = g.birthday
returning p.name as "birthday cleared";

-- Take the line off, and the newline that was put in front of it, without
-- touching anything else the man's notes say. A man whose notes were only
-- that line ends with no notes rather than a blank one.
update people
set notes = nullif(
      btrim(
        replace(
          replace(notes, chr(10) || 'Birthday is approximate: only the year is reliable (shidduch list, Dec 2026).', ''),
          'Birthday is approximate: only the year is reliable (shidduch list, Dec 2026).', ''
        )
      ),
      ''
    )
where notes like '%Birthday is approximate%'
returning name as "note removed", notes;

-- Both should be 0. If either is not, say so before closing the tab.
select
  (select count(*) from people where notes like '%Birthday is approximate%')
    as "notes still saying approximate",
  (select count(*) from people p join guessed g on p.name = g.name and p.birthday = g.birthday)
    as "guessed dates still set",
  (select count(*) from people where in_night_seder and active and birthday is not null)
    as "night seder men with a birthday";
