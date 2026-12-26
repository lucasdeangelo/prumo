-- Guests get an order of their own, changed by dragging, like the checklist. The lists that exist
-- keep the alphabetical order they had until now; whoever is added goes to the end.
begin;

alter table public.planning_guests add column position integer not null default 0;

update public.planning_guests g
set position = o.place
from (select id, row_number() over (partition by planning_id order by lower(name), created_at) - 1 as place from public.planning_guests) o
where o.id = g.id;

commit;
