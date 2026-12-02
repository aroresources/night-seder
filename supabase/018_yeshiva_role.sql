-- 018_yeshiva_role.sql
--
-- Night Seder — "rabbi" becomes "yeshiva".
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run more than once.
--
-- The word was wrong from the start: the distinction being drawn is between
-- a man in yeshiva and a man at work, not between clergy and laity. The
-- stored value changes with the label rather than being left behind, because
-- a database that says 'rabbi' where the screen says "Yeshiva" is a trap for
-- whoever reads it next — including the CSV that comes out of Reports.
--
-- Run this BEFORE the code that goes with it is deployed, and tell Claude as
-- soon as it is done. In between, the old deployed code still writes
-- 'rabbi', which this constraint now refuses, so saving a man would fail.
--
-- The constraint is looked up rather than named from memory: a
-- `drop constraint if exists` on a wrong name succeeds and does nothing,
-- and the update would then fail with the old constraint still in force.

do $$
declare constraint_name text;
begin
  for constraint_name in
    select conname from pg_constraint
     where conrelid = 'people'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table people drop constraint %I', constraint_name);
  end loop;
end $$;

update people set role = 'yeshiva' where role = 'rabbi';

alter table people
  add constraint people_role_check check (role in ('yeshiva', 'working'));

-- What changed.

select
  (select count(*) from people where role = 'yeshiva')     as "yeshiva",
  (select count(*) from people where role = 'working')     as "working",
  (select count(*) from people where role = 'rabbi')       as "still rabbi (expect 0)",
  (select pg_get_constraintdef(oid) from pg_constraint
    where conrelid = 'people'::regclass and conname = 'people_role_check')
                                                           as "the new rule";
