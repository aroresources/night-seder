-- Remove the "Tzvi Rubinfeld" donor row that was typed in by hand while the
-- donations screens were being tested.
--
-- The app itself never deletes a donor, on purpose: what a man gave is a
-- record of money that actually arrived, and deleting him would delete that.
-- This row has no gifts against it and no man in the program behind it — the
-- Rubinfelds on the lists are Tzviki and Yosef, each with his own linked
-- donor record — so there is nothing to lose.
--
-- Both conditions are in the statement rather than taken on trust. If this
-- row has somehow been linked to a man, or had a gift recorded against it
-- since, the delete does nothing at all and the counts below say so.

delete from donors
where id = 'b5e172ba-06d7-4f40-abe9-d18a7c1e0f9f'
  and person_id is null
  and not exists (select 1 from donations where donations.donor_id = donors.id);

select
  (select count(*) from donors) as "donors",
  (select count(*) from donors where lower(name) = 'tzvi rubinfeld') as "any Tzvi Rubinfeld left";
