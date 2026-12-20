-- Statement import (design: "Importar extrato · sem Open Finance"). A file the person downloaded
-- from the bank app (OFX, CSV or PDF) becomes a draft with the lines read from it; the person picks
-- the account, maps unknown CSV columns once, reviews and imports. Imported lines are transactions
-- with source 'import' and point back to their import, so the whole import can be undone.
begin;

create table public.statement_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  account_id uuid,
  status text not null default 'draft' check (status in ('draft', 'imported', 'undone')),
  format text not null check (format in ('ofx', 'csv', 'pdf')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_size integer not null check (file_size between 0 and 10485760),
  -- What the file says about itself (OFX header, or a guess from the name and lines).
  bank_name text,
  bank_code text,
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9]{4}$'),
  period_start date,
  period_end date,
  statement_balance_cents bigint,
  -- CSV: the raw cells, kept until the columns are known. PDF: one cell per line.
  raw_table jsonb,
  mapping jsonb,
  -- Lines read from the file: [{ date, description, amountCents (signed), balanceCents?, ref, uncertain? }].
  entries jsonb not null default '[]'::jsonb,
  apply_rules boolean not null default true,
  imported_count integer not null default 0,
  skipped_count integer not null default 0,
  ours_count integer not null default 0,
  ours_cents bigint not null default 0,
  -- Account balance before the import, restored on undo when nothing changed it since.
  set_balance boolean not null default false,
  previous_balance_cents bigint,
  previous_balance_synced_at timestamptz,
  created_at timestamptz not null default now(),
  imported_at timestamptz,
  undone_at timestamptz,
  unique (user_id, id),
  foreign key (user_id, account_id) references public.accounts(user_id, id) on delete cascade
);

create index statement_imports_account_idx on public.statement_imports (account_id, imported_at desc) where status = 'imported';
create index statement_imports_drafts_idx on public.statement_imports (user_id, created_at) where status = 'draft';

alter table public.statement_imports enable row level security;
alter table public.statement_imports force row level security;
create policy statement_imports_select on public.statement_imports for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.statement_imports from public, anon, authenticated;
grant select on public.statement_imports to authenticated;
grant all on public.statement_imports to service_role;

alter table public.transactions
  add column import_id uuid references public.statement_imports(id) on delete set null;
create index transactions_import_idx on public.transactions (import_id) where import_id is not null;

-- Per account: the CSV columns indicated once ("o Prumo lembra") and the monthly reminder.
alter table public.accounts
  add column statement_mapping jsonb,
  add column statement_reminder boolean not null default false;

commit;
