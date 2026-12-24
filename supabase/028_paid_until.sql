-- 028_paid_until.sql
--
-- When a man stopped being paid.
--
-- "Gets paid" is a bare yes or no, so taking the tick off removed him from
-- every payment period at once — including the months he was genuinely owed
-- for. The date he stopped is what separates the two: periods that start on
-- or before it still list him, and periods after it do not.
--
-- Kept by a trigger rather than by the screen, the same way `sms_opt_in_at`
-- is: it is a fact about the arrangement, and it should not depend on which
-- screen did the untick.
--
-- Nobody already unticked gets a date. We do not know when those men
-- stopped, and a guessed date would put a man back onto months he may not
-- have been owed for. Their periods read exactly as they do today, and the
-- date can be filled in by hand on a man's page where it matters.
--
-- The last statement prints what was made. Read it before closing the tab.

alter table people add column if not exists paid_until date;

create or replace function people_track_paid_until() returns trigger as $$
begin
  if new.gets_paid then
    -- Still being paid: there is no end to record.
    new.paid_until := null;
  elsif coalesce(old.gets_paid, false) then
    -- The tick has just come off. Today is the day it stopped.
    new.paid_until := current_date;
  end if;
  -- Already unticked and left alone: whatever date is there is kept, so a
  -- correction typed in by hand survives the next edit of his page.
  return new;
end;
$$ language plpgsql;

drop trigger if exists people_paid_until on people;
create trigger people_paid_until
  before insert or update of gets_paid on people
  for each row execute function people_track_paid_until();

select
  (select count(*) from people where gets_paid)               as "paid now",
  (select count(*) from people where paid_until is not null)  as "with an end date (expect 0)",
  (select count(*) from pg_trigger
    where tgname = 'people_paid_until' and not tgisinternal)  as "trigger in place (expect 1)";
