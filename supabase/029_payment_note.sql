-- 029_payment_note.sql
--
-- A standing note about how a man is paid.
--
-- Not a note about one payment — payments already carry one of those. This is
-- the thing you would otherwise have to remember every month: pays his brother
-- instead, holds it until after Pesach, two cheques not one. It is written on
-- his page and read back on the Payments screen at the moment the money is
-- being entered, which is the only moment it matters.
--
-- Nullable and empty for everybody. There is nothing to backfill.
--
-- The last statement prints what was made. Read it before closing the tab.

alter table people add column if not exists payment_note text;

select
  (select count(*) from people)                                as "people",
  (select count(*) from people where payment_note is not null) as "with a note (expect 0)",
  (select count(*) from information_schema.columns
    where table_name = 'people' and column_name = 'payment_note')
                                                               as "column in place (expect 1)";
