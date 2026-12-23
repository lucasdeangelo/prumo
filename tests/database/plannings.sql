-- Runs only against the local prumo_test database with bootstrap.sql applied.
\set ON_ERROR_STOP on
begin;

insert into auth.users(id) values
  ('a8000000-0000-4000-8000-00000000000a'),
  ('b8000000-0000-4000-8000-00000000000b'),
  ('c8000000-0000-4000-8000-00000000000c');
select public.ensure_profile('a8000000-0000-4000-8000-00000000000a', 'Ana');
select public.ensure_profile('b8000000-0000-4000-8000-00000000000b', 'Rafa');
select public.ensure_profile('c8000000-0000-4000-8000-00000000000c', 'Caio');

insert into public.households(id) values ('f8000000-0000-4000-8000-0000000000f8');
insert into public.household_members(household_id, user_id, color) values
  ('f8000000-0000-4000-8000-0000000000f8', 'a8000000-0000-4000-8000-00000000000a', 'blue'),
  ('f8000000-0000-4000-8000-0000000000f8', 'b8000000-0000-4000-8000-00000000000b', 'terracotta');

insert into public.plannings(id, owner_id, household_id, space, kind, name, starts_on, ends_on) values
  ('a8100000-0000-4000-8000-00000000000a', 'a8000000-0000-4000-8000-00000000000a', null, 'meu', 'party', 'Surpresa do Rafa', '2027-02-27', '2027-02-27'),
  ('a8200000-0000-4000-8000-00000000000a', 'a8000000-0000-4000-8000-00000000000a', 'f8000000-0000-4000-8000-0000000000f8', 'nosso', 'trip', 'Salvador', '2027-03-12', '2027-03-18');
insert into public.planning_items(id, planning_id, category, title, amount_cents) values
  ('a8300000-0000-4000-8000-00000000000a', 'a8100000-0000-4000-8000-00000000000a', 'Convites', 'Lista de convidados', null),
  ('a8400000-0000-4000-8000-00000000000a', 'a8200000-0000-4000-8000-00000000000a', 'Reservas', 'Hotel', 336000);
insert into public.planning_stops(planning_id, day, title) values ('a8200000-0000-4000-8000-00000000000a', '2027-03-12', 'Voo');
insert into public.planning_guests(planning_id, name, people) values ('a8100000-0000-4000-8000-00000000000a', 'Tia Lúcia', 3);
insert into public.planning_files(planning_id, kind, storage_path, name, mime, size_bytes) values
  ('a8100000-0000-4000-8000-00000000000a', 'photo', 'x/1.jpg', 'Convite', 'image/jpeg', 100),
  ('a8200000-0000-4000-8000-00000000000a', 'photo', 'x/2.jpg', 'Praia', 'image/jpeg', 100);
insert into public.transactions(id, user_id, amount_cents, type, transaction_date, source) values
  ('b8500000-0000-4000-8000-00000000000b', 'b8000000-0000-4000-8000-00000000000b', 100800, 'debit', '2026-11-02', 'manual');

do $$ begin
  -- A Nosso row needs the household, and the return cannot come before the departure.
  begin
    insert into public.plannings(owner_id, space, kind, name, starts_on, ends_on) values ('a8000000-0000-4000-8000-00000000000a', 'nosso', 'trip', 'x', '2027-01-01', '2027-01-02');
    raise exception 'Nosso planning without household accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.plannings(owner_id, space, kind, name, starts_on, ends_on) values ('a8000000-0000-4000-8000-00000000000a', 'meu', 'trip', 'x', '2027-01-02', '2027-01-01');
    raise exception 'Return before departure accepted';
  exception when check_violation then null;
  end;
  -- An instalment or a file cannot hang on an item of another planning.
  begin
    insert into public.planning_payments(planning_id, item_id, label, amount_cents) values ('a8200000-0000-4000-8000-00000000000a', 'a8300000-0000-4000-8000-00000000000a', 'x', 100);
    raise exception 'Instalment of another planning accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.planning_files(planning_id, item_id, kind, storage_path, name, mime, size_bytes) values ('a8200000-0000-4000-8000-00000000000a', 'a8300000-0000-4000-8000-00000000000a', 'photo', 'x/3.jpg', 'x', 'image/jpeg', 1);
    raise exception 'File on an item of another planning accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.planning_files(planning_id, kind, storage_path, name, mime, size_bytes) values ('a8200000-0000-4000-8000-00000000000a', 'photo', 'x/4.pdf', 'x', 'application/pdf', 1);
    raise exception 'PDF accepted as a photo';
  exception when check_violation then null;
  end;
  -- The debit has to be of the person it is recorded for.
  begin
    insert into public.planning_payments(planning_id, item_id, label, amount_cents, paid_on, transaction_user_id, transaction_id)
      values ('a8200000-0000-4000-8000-00000000000a', 'a8400000-0000-4000-8000-00000000000a', 'Sinal', 100800, '2026-11-02', 'a8000000-0000-4000-8000-00000000000a', 'b8500000-0000-4000-8000-00000000000b');
    raise exception 'Instalment on another person''s debit accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Only one quote chosen per item.
insert into public.planning_quotes(planning_id, item_id, supplier, amount_cents, chosen) values
  ('a8200000-0000-4000-8000-00000000000a', 'a8400000-0000-4000-8000-00000000000a', 'Hotel A', 336000, true);
do $$ begin
  begin
    insert into public.planning_quotes(planning_id, item_id, supplier, amount_cents, chosen) values
      ('a8200000-0000-4000-8000-00000000000a', 'a8400000-0000-4000-8000-00000000000a', 'Hotel B', 300000, true);
    raise exception 'Two chosen quotes accepted';
  exception when unique_violation then null;
  end;
end $$;

-- When the debit goes away the instalment stays paid, without the link.
insert into public.planning_payments(id, planning_id, item_id, label, amount_cents, paid_on, paid_by, transaction_user_id, transaction_id) values
  ('a8600000-0000-4000-8000-00000000000a', 'a8200000-0000-4000-8000-00000000000a', 'a8400000-0000-4000-8000-00000000000a', 'Sinal', 100800, '2026-11-02', 'b8000000-0000-4000-8000-00000000000b', 'b8000000-0000-4000-8000-00000000000b', 'b8500000-0000-4000-8000-00000000000b');
delete from public.transactions where id = 'b8500000-0000-4000-8000-00000000000b';
do $$ begin
  if not exists (select 1 from public.planning_payments where id = 'a8600000-0000-4000-8000-00000000000a' and transaction_id is null and paid_on is not null) then
    raise exception 'Instalment lost with its debit';
  end if;
end $$;

set local role authenticated;

set local request.jwt.claim.sub = 'a8000000-0000-4000-8000-00000000000a';
do $$ begin
  if (select count(*) from public.plannings) <> 2 then raise exception 'Ana should see both plannings'; end if;
  if (select count(*) from public.planning_items) <> 2 then raise exception 'Ana should see both items'; end if;
end $$;

-- Rafa: the trip, and nothing of the party Ana keeps in Meu.
set local request.jwt.claim.sub = 'b8000000-0000-4000-8000-00000000000b';
do $$ begin
  if (select count(*) from public.plannings) <> 1 then raise exception 'Rafa should see only the Nosso planning'; end if;
  if (select count(*) from public.planning_items) <> 1 then raise exception 'Item of a Meu planning leaked'; end if;
  if (select count(*) from public.planning_stops) <> 1 then raise exception 'Rafa should see the stop'; end if;
  if (select count(*) from public.planning_files) <> 1 then raise exception 'File of a Meu planning leaked'; end if;
  if exists (select 1 from public.planning_guests) then raise exception 'Guests of a Meu planning leaked'; end if;
end $$;

set local request.jwt.claim.sub = 'c8000000-0000-4000-8000-00000000000c';
do $$ begin
  if exists (select 1 from public.plannings) or exists (select 1 from public.planning_items) or exists (select 1 from public.planning_payments) or exists (select 1 from public.planning_quotes) then
    raise exception 'Planning leaked outside the couple';
  end if;
end $$;

reset role;
do $$
declare
  t text;
begin
  foreach t in array array['plannings', 'planning_days', 'planning_stops', 'planning_items', 'planning_payments', 'planning_quotes', 'planning_links', 'planning_files', 'planning_guests'] loop
    if has_table_privilege('authenticated', 'public.' || t, 'INSERT') or has_table_privilege('authenticated', 'public.' || t, 'UPDATE') or has_table_privilege('authenticated', 'public.' || t, 'DELETE') then
      raise exception 'authenticated can write %', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT') then raise exception 'anon can read %', t; end if;
  end loop;
end $$;

rollback;
