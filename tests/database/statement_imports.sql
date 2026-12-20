-- Runs only against the local prumo_test database with bootstrap.sql applied.
\set ON_ERROR_STOP on
begin;

insert into auth.users(id) values
  ('a8000000-0000-4000-8000-00000000000a'),
  ('b8000000-0000-4000-8000-00000000000b');
select public.ensure_profile('a8000000-0000-4000-8000-00000000000a', 'Ana');
select public.ensure_profile('b8000000-0000-4000-8000-00000000000b', 'Bia');

insert into public.accounts(id, user_id, name, is_manual) values
  ('a8100000-0000-4000-8000-00000000000a', 'a8000000-0000-4000-8000-00000000000a', 'Inter A', true),
  ('b8100000-0000-4000-8000-00000000000b', 'b8000000-0000-4000-8000-00000000000b', 'Inter B', true);

insert into public.statement_imports(id, user_id, account_id, status, format, file_name, file_size, entries) values
  ('a8200000-0000-4000-8000-00000000000a', 'a8000000-0000-4000-8000-00000000000a', 'a8100000-0000-4000-8000-00000000000a', 'imported', 'ofx', 'a.ofx', 10, '[]'),
  ('b8200000-0000-4000-8000-00000000000b', 'b8000000-0000-4000-8000-00000000000b', 'b8100000-0000-4000-8000-00000000000b', 'draft', 'csv', 'b.csv', 10, '[]');

-- An import never points at another person's account.
do $$ begin
  begin
    insert into public.statement_imports(user_id, account_id, format, file_name, file_size)
      values ('a8000000-0000-4000-8000-00000000000a', 'b8100000-0000-4000-8000-00000000000b', 'ofx', 'x.ofx', 1);
    raise exception 'Import into another person''s account accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Imported lines are facts with their own identity: the same line twice is refused.
insert into public.transactions(user_id, account_id, amount_cents, type, transaction_date, source, external_reference, import_id)
  values ('a8000000-0000-4000-8000-00000000000a', 'a8100000-0000-4000-8000-00000000000a', 2146, 'debit', '2026-11-12', 'import', 'stmt:a8100000-0000-4000-8000-00000000000a:f:A2', 'a8200000-0000-4000-8000-00000000000a');
do $$ begin
  begin
    insert into public.transactions(user_id, account_id, amount_cents, type, transaction_date, source, external_reference)
      values ('a8000000-0000-4000-8000-00000000000a', 'a8100000-0000-4000-8000-00000000000a', 2146, 'debit', '2026-11-12', 'import', 'stmt:a8100000-0000-4000-8000-00000000000a:f:A2');
    raise exception 'Duplicate imported line accepted';
  exception when unique_violation then null;
  end;
end $$;

-- Writes stay on the server; anonymous visitors read nothing.
do $$ begin
  if has_table_privilege('authenticated', 'public.statement_imports', 'INSERT')
    or has_table_privilege('authenticated', 'public.statement_imports', 'UPDATE')
    or has_table_privilege('authenticated', 'public.statement_imports', 'DELETE') then
    raise exception 'Direct write granted on statement_imports';
  end if;
  if has_table_privilege('anon', 'public.statement_imports', 'SELECT') then raise exception 'Anonymous read granted on statement_imports'; end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = 'a8000000-0000-4000-8000-00000000000a';
do $$ begin
  if (select count(*) from public.statement_imports) <> 1 then raise exception 'Owner does not see exactly their import'; end if;
end $$;
set local request.jwt.claim.sub = 'b8000000-0000-4000-8000-00000000000b';
do $$ begin
  if exists (select 1 from public.statement_imports where file_name = 'a.ofx') then raise exception 'Other person sees an import'; end if;
end $$;

rollback;
\echo 'PASS: statement imports isolation, same-tenant account, line identity'
