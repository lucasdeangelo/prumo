-- Runs only against the local prumo_test database with bootstrap.sql applied.
\set ON_ERROR_STOP on
begin;

insert into auth.users(id) values
  ('a7000000-0000-4000-8000-00000000000a'),
  ('b7000000-0000-4000-8000-00000000000b'),
  ('c7000000-0000-4000-8000-00000000000c');
select public.ensure_profile('a7000000-0000-4000-8000-00000000000a', 'Ana');
select public.ensure_profile('b7000000-0000-4000-8000-00000000000b', 'Rafa');
select public.ensure_profile('c7000000-0000-4000-8000-00000000000c', 'Caio');

insert into public.households(id) values ('f7000000-0000-4000-8000-0000000000f7');
insert into public.household_members(household_id, user_id, color) values
  ('f7000000-0000-4000-8000-0000000000f7', 'a7000000-0000-4000-8000-00000000000a', 'blue'),
  ('f7000000-0000-4000-8000-0000000000f7', 'b7000000-0000-4000-8000-00000000000b', 'terracotta');

insert into public.purchase_plans(id, owner_id, household_id, space, kind, name, budget_cents) values
  ('a7100000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-00000000000a', null, 'meu', 'big', 'Bicicleta da Ana', 150000),
  ('a7200000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-00000000000a', 'f7000000-0000-4000-8000-0000000000f7', 'nosso', 'big', 'Geladeira', 389900);
insert into public.purchase_links(plan_id, url, store, title, price_cents, added_by) values
  ('a7200000-0000-4000-8000-00000000000a', 'https://loja.example/geladeira', 'Loja', 'Geladeira 480 L', 389900, 'a7000000-0000-4000-8000-00000000000a');
insert into public.shopping_lists(id, owner_id, household_id, space, kind, name, hidden_from) values
  ('a7300000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-00000000000a', 'f7000000-0000-4000-8000-0000000000f7', 'nosso', 'market', 'Lista do mês', null),
  ('a7400000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-00000000000a', 'f7000000-0000-4000-8000-0000000000f7', 'nosso', 'diverse', 'Aniversário do Rafa', 'b7000000-0000-4000-8000-00000000000b');
insert into public.shopping_list_items(list_id, name, added_by) values
  ('a7300000-0000-4000-8000-00000000000a', 'Arroz', 'a7000000-0000-4000-8000-00000000000a'),
  ('a7400000-0000-4000-8000-00000000000a', 'Presente', 'a7000000-0000-4000-8000-00000000000a');

-- A Nosso row needs the household; a Meu row cannot carry one.
do $$ begin
  begin
    insert into public.purchase_plans(owner_id, space, kind, name) values ('a7000000-0000-4000-8000-00000000000a', 'nosso', 'big', 'x');
    raise exception 'Nosso plan without household accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.shopping_lists(owner_id, space, kind, name, hidden_from) values ('a7000000-0000-4000-8000-00000000000a', 'meu', 'diverse', 'x', 'b7000000-0000-4000-8000-00000000000b');
    raise exception 'Surprise list outside Nosso accepted';
  exception when check_violation then null;
  end;
end $$;

-- A charge only points at a debit of the same person.
insert into public.transactions(id, user_id, amount_cents, type, transaction_date, source) values
  ('b7500000-0000-4000-8000-00000000000b', 'b7000000-0000-4000-8000-00000000000b', 91870, 'debit', '2026-11-05', 'manual');
do $$ begin
  begin
    insert into public.purchase_charges(plan_id, user_id, transaction_id, amount_cents, charged_on)
      values ('a7200000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-00000000000a', 'b7500000-0000-4000-8000-00000000000b', 91870, '2026-11-05');
    raise exception 'Charge on another person''s debit accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

set local role authenticated;

-- Ana: her Meu plan, the Nosso plan and both lists.
set local request.jwt.claim.sub = 'a7000000-0000-4000-8000-00000000000a';
do $$ begin
  if (select count(*) from public.purchase_plans) <> 2 then raise exception 'Ana should see 2 plans'; end if;
  if (select count(*) from public.shopping_lists) <> 2 then raise exception 'Ana should see 2 lists'; end if;
  if (select count(*) from public.shopping_list_items) <> 2 then raise exception 'Ana should see 2 items'; end if;
end $$;

-- Rafa: only Nosso, and nothing of the surprise list, not even that it exists.
set local request.jwt.claim.sub = 'b7000000-0000-4000-8000-00000000000b';
do $$ begin
  if (select count(*) from public.purchase_plans) <> 1 then raise exception 'Rafa should see only the Nosso plan'; end if;
  if (select count(*) from public.purchase_links) <> 1 then raise exception 'Rafa should see the Nosso link'; end if;
  if exists (select 1 from public.shopping_lists where id = 'a7400000-0000-4000-8000-00000000000a') then raise exception 'Surprise list leaked to Rafa'; end if;
  if (select count(*) from public.shopping_list_items) <> 1 then raise exception 'Surprise item leaked to Rafa'; end if;
end $$;

-- Caio, outside the couple: nothing.
set local request.jwt.claim.sub = 'c7000000-0000-4000-8000-00000000000c';
do $$ begin
  if exists (select 1 from public.purchase_plans) or exists (select 1 from public.purchase_links)
    or exists (select 1 from public.shopping_lists) or exists (select 1 from public.shopping_list_items) then
    raise exception 'Outsider sees purchases';
  end if;
end $$;

reset role;

-- Writes stay on the server.
do $$ begin
  if has_table_privilege('authenticated', 'public.purchase_plans', 'INSERT')
    or has_table_privilege('authenticated', 'public.shopping_list_items', 'UPDATE')
    or has_table_privilege('anon', 'public.purchase_plans', 'SELECT') then
    raise exception 'Purchases writable by clients';
  end if;
end $$;

rollback;
