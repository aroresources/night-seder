-- 020_take_the_guessed_birthdays_back_out.sql
--
-- Undoes part of 019. Paste this whole file into the Supabase SQL editor and
-- press Run. Safe to run more than once.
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
-- No temporary table here, on purpose. An earlier draft built one and did
-- nothing when it was run; rather than work out which statement lost it,
-- this version is two plain updates with nothing to lose.

-- Each date goes only if it is STILL the guess 019 wrote. If a real birthday
-- has been typed on his page since, this leaves it alone.
update people
set birthday = null
where (name = 'Chesky Friedman' and birthday = '1998-01-01')
   or (name = 'Moshe Benjamin'  and birthday = '2000-01-01')
   or (name = 'Moshe Sokol'     and birthday = '1999-01-01')
   or (name = 'Yitzchok Lieber' and birthday = '2000-01-01')
   or (name = 'Yoel Buchbinder' and birthday = '1999-05-01');

-- Take the line off, and the newline put in front of it, without touching
-- anything else his notes say. A man whose notes were only that line ends
-- with no notes rather than a blank one.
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
where notes like '%Birthday is approximate%';

-- Both numbers should come back 0.
select
  count(*) filter (
    where birthday is not null
      and name in ('Chesky Friedman', 'Moshe Benjamin', 'Moshe Sokol',
                   'Yitzchok Lieber', 'Yoel Buchbinder')
  ) as "guessed dates still set",
  count(*) filter (where notes like '%Birthday is approximate%')
    as "notes still saying approximate"
from people;
