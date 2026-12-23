-- Planejamentos: trips, events and parties. Each one has a checklist (with instalments, quotes,
-- links and files), a schedule by day, and for a party the guests. The amounts of the checklist
-- and of the schedule add up against the budget; an instalment can point at the bank debit that
-- paid it.
--
-- Space: as in Compras, 'meu' is seen by its owner and 'nosso' by both members of the household.
-- Every child row carries planning_id, so one rule covers all of them, and composite keys keep an
-- instalment, a link or a file inside the planning of its item. Writes go through the server
-- (service_role). Photos and attachments live in the private bucket 'plannings'; the server checks
-- access and serves them.
begin;

create table public.plannings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  space text not null check (space in ('meu', 'nosso')),
  kind text not null check (kind in ('trip', 'event', 'party')),
  name text not null check (char_length(trim(name)) between 1 and 80),
  place text check (place is null or char_length(place) between 1 and 160),
  -- "padrinhos", "na casa nova".
  note text check (note is null or char_length(note) between 1 and 80),
  starts_on date not null,
  ends_on date not null,
  start_time time,
  budget_cents bigint check (budget_cents is null or budget_cents > 0),
  goal_id uuid references public.goals(id) on delete set null,
  shopping_list_id uuid references public.shopping_lists(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((space = 'nosso') = (household_id is not null)),
  check (ends_on between starts_on and starts_on + 120)
);
create index plannings_owner_idx on public.plannings (owner_id, starts_on) where space = 'meu';
create index plannings_household_idx on public.plannings (household_id, starts_on) where space = 'nosso';
create index plannings_goal_idx on public.plannings (goal_id) where goal_id is not null;
create index plannings_list_idx on public.plannings (shopping_list_id) where shopping_list_id is not null;

-- Title and remark of a day of the schedule; a day without a row simply has none.
create table public.planning_days (
  planning_id uuid not null references public.plannings(id) on delete cascade,
  day date not null,
  title text check (title is null or char_length(trim(title)) between 1 and 80),
  note text check (note is null or char_length(note) between 1 and 80),
  primary key (planning_id, day)
);

create table public.planning_stops (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  day date not null,
  at_time time,
  title text not null check (char_length(trim(title)) between 1 and 100),
  -- "Restaurante", "Passeio a pé", "Voo".
  category text check (category is null or char_length(category) between 1 and 40),
  duration_min integer check (duration_min between 1 and 1440),
  address text check (address is null or char_length(address) between 1 and 200),
  cost_cents bigint check (cost_cents is null or cost_cents > 0),
  estimated boolean not null default false,
  reservation text check (reservation is null or char_length(reservation) between 1 and 80),
  tip text check (tip is null or char_length(tip) between 1 and 160),
  note text check (note is null or char_length(note) between 1 and 500),
  done_at timestamptz,
  done_by uuid references public.profiles(id) on delete set null,
  position integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (planning_id, id)
);
create index planning_stops_day_idx on public.planning_stops (planning_id, day, at_time);

create table public.planning_items (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  -- Group of the checklist: "Reservas", "Mala", "Comida e bebida".
  category text not null default 'Outros' check (char_length(trim(category)) between 1 and 40),
  title text not null check (char_length(trim(title)) between 1 and 100),
  due_on date,
  amount_cents bigint check (amount_cents is null or amount_cents > 0),
  estimated boolean not null default false,
  -- "Diária" 56000 x 6.
  unit_label text check (unit_label is null or char_length(unit_label) between 1 and 40),
  unit_cents bigint check (unit_cents is null or unit_cents > 0),
  unit_count integer check (unit_count between 1 and 9999),
  address text check (address is null or char_length(address) between 1 and 200),
  address_note text check (address_note is null or char_length(address_note) between 1 and 160),
  note text check (note is null or char_length(note) between 1 and 1000),
  -- Null: both take care of it.
  responsible_id uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  done_by uuid references public.profiles(id) on delete set null,
  position integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (planning_id, id)
);
create index planning_items_list_idx on public.planning_items (planning_id, position, created_at);

create table public.planning_payments (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  item_id uuid not null,
  label text not null check (char_length(trim(label)) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0),
  due_on date,
  paid_on date,
  paid_by uuid references public.profiles(id) on delete set null,
  -- The bank debit that paid it, always one of the person who paid. Merchant and account are copied
  -- so the partner reads them here without seeing the transaction itself.
  transaction_user_id uuid,
  transaction_id uuid,
  merchant text check (merchant is null or char_length(merchant) <= 120),
  account_label text check (account_label is null or char_length(account_label) <= 80),
  created_at timestamptz not null default now(),
  foreign key (planning_id, item_id) references public.planning_items(planning_id, id) on delete cascade,
  foreign key (transaction_user_id, transaction_id) references public.transactions(user_id, id)
    on delete set null (transaction_user_id, transaction_id),
  unique (transaction_id),
  check ((transaction_id is null) = (transaction_user_id is null)),
  check (transaction_id is null or paid_on is not null)
);
create index planning_payments_item_idx on public.planning_payments (planning_id, item_id, due_on);

create table public.planning_quotes (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  item_id uuid not null,
  supplier text not null check (char_length(trim(supplier)) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0),
  chosen boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (planning_id, item_id) references public.planning_items(planning_id, id) on delete cascade
);
create index planning_quotes_item_idx on public.planning_quotes (planning_id, item_id);
create unique index planning_quotes_chosen_idx on public.planning_quotes (item_id) where chosen;

create table public.planning_links (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  item_id uuid,
  stop_id uuid,
  url text not null check (char_length(url) <= 2000 and url ~* '^https?://'),
  title text not null check (char_length(trim(title)) between 1 and 160),
  note text check (note is null or char_length(note) between 1 and 120),
  created_at timestamptz not null default now(),
  foreign key (planning_id, item_id) references public.planning_items(planning_id, id) on delete cascade,
  foreign key (planning_id, stop_id) references public.planning_stops(planning_id, id) on delete cascade,
  check (num_nonnulls(item_id, stop_id) = 1)
);
create index planning_links_planning_idx on public.planning_links (planning_id);

create table public.planning_files (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  -- Neither: a photo of the planning itself (the album).
  item_id uuid,
  stop_id uuid,
  kind text not null check (kind in ('photo', 'attachment')),
  storage_path text not null unique check (char_length(storage_path) <= 200),
  name text not null check (char_length(trim(name)) between 1 and 120),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (planning_id, item_id) references public.planning_items(planning_id, id) on delete cascade,
  foreign key (planning_id, stop_id) references public.planning_stops(planning_id, id) on delete cascade,
  check (num_nonnulls(item_id, stop_id) <= 1),
  check (kind = 'attachment' or mime like 'image/%')
);
create index planning_files_planning_idx on public.planning_files (planning_id, created_at);

create table public.planning_guests (
  id uuid primary key default gen_random_uuid(),
  planning_id uuid not null references public.plannings(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  -- "Tia Lúcia e família": one row, several people.
  people integer not null default 1 check (people between 1 and 50),
  status text not null default 'pending' check (status in ('pending', 'yes', 'no')),
  created_at timestamptz not null default now()
);
create index planning_guests_planning_idx on public.planning_guests (planning_id, name);

create trigger plannings_updated_at before update on public.plannings for each row execute function public.set_updated_at();
create trigger planning_stops_updated_at before update on public.planning_stops for each row execute function public.set_updated_at();
create trigger planning_items_updated_at before update on public.planning_items for each row execute function public.set_updated_at();

alter table public.plannings enable row level security;
alter table public.plannings force row level security;
create policy plannings_select on public.plannings for select to authenticated
  using ((select public.can_see_space(owner_id, household_id, space)));

do $$
declare
  child text;
begin
  foreach child in array array['planning_days', 'planning_stops', 'planning_items', 'planning_payments', 'planning_quotes', 'planning_links', 'planning_files', 'planning_guests'] loop
    execute format('alter table public.%I enable row level security', child);
    execute format('alter table public.%I force row level security', child);
    -- The subquery is itself filtered by the policy of plannings.
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.plannings p where p.id = planning_id))', child || '_select', child);
  end loop;
end;
$$;

revoke all on public.plannings, public.planning_days, public.planning_stops, public.planning_items, public.planning_payments,
  public.planning_quotes, public.planning_links, public.planning_files, public.planning_guests from public, anon, authenticated;
grant select on public.plannings, public.planning_days, public.planning_stops, public.planning_items, public.planning_payments,
  public.planning_quotes, public.planning_links, public.planning_files, public.planning_guests to authenticated;
grant all on public.plannings, public.planning_days, public.planning_stops, public.planning_items, public.planning_payments,
  public.planning_quotes, public.planning_links, public.planning_files, public.planning_guests to service_role;

-- Private bucket, no policy for the browser roles: only the server reads and writes it.
-- The bare database of `npm run test:db` has no storage schema.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('plannings', 'plannings', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end;
$$;

commit;
