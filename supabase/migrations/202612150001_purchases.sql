-- Compras: purchase plans (fixa, semanal, imprevisto, grande), product links with a price history,
-- money put aside for a plan, the reserve for imprevistos, and shopping lists (mercado, diversas)
-- that get linked to the bank debit once the purchase is made.
--
-- Space: 'meu' rows are seen by their owner only; 'nosso' rows by both members of the household.
-- A list hidden from the partner (modo surpresa) is seen by its owner only. Writes go through the
-- server (service_role), like the rest of the couple tables.
begin;

create table public.purchase_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  space text not null check (space in ('meu', 'nosso')),
  kind text not null check (kind in ('fixed', 'weekly', 'unforeseen', 'big')),
  name text not null check (char_length(trim(name)) between 1 and 80),
  -- product: links of the same model in different stores. type: different models to compare.
  mode text not null default 'product' check (mode in ('product', 'type')),
  category text check (category is null or char_length(category) between 1 and 40),
  -- fixed: per month · weekly: per week · unforeseen: expected cost · big: ceiling to spend.
  budget_cents bigint check (budget_cents is null or budget_cents > 0),
  monthly_saving_cents bigint check (monthly_saving_cents is null or monthly_saving_cents > 0),
  day_of_month smallint check (day_of_month between 1 and 31),
  weekday smallint check (weekday between 0 and 6),
  alert_below_cents bigint check (alert_below_cents is null or alert_below_cents > 0),
  requirements text[] not null default '{}' check (cardinality(requirements) <= 12),
  chosen_link_id uuid,
  status text not null default 'active' check (status in ('active', 'bought', 'archived')),
  bought_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((space = 'nosso') = (household_id is not null))
);
create index purchase_plans_owner_idx on public.purchase_plans (owner_id, status) where space = 'meu';
create index purchase_plans_household_idx on public.purchase_plans (household_id, status) where space = 'nosso';

create table public.purchase_links (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.purchase_plans(id) on delete cascade,
  url text not null check (char_length(url) <= 2000 and url ~* '^https?://'),
  store text not null check (char_length(store) between 1 and 60),
  title text not null check (char_length(trim(title)) between 1 and 160),
  image_url text check (image_url is null or (char_length(image_url) <= 2000 and image_url ~* '^https://')),
  price_cents bigint check (price_cents is null or price_cents > 0),
  -- "ou 10x de R$ 429,90 · frete grátis", "Forno 90 L · acendimento automático".
  price_note text check (price_note is null or char_length(price_note) <= 120),
  details text check (details is null or char_length(details) <= 160),
  added_by uuid not null references public.profiles(id) on delete restrict,
  last_checked_at timestamptz,
  check_failed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (plan_id, url)
);
alter table public.purchase_plans
  add constraint purchase_plans_chosen_link_fk foreign key (chosen_link_id) references public.purchase_links(id) on delete set null;

-- One price per link per day: the daily check and manual corrections upsert here.
create table public.purchase_link_prices (
  link_id uuid not null references public.purchase_links(id) on delete cascade,
  checked_on date not null,
  price_cents bigint not null check (price_cents > 0),
  primary key (link_id, checked_on)
);

-- "Guardado": money each person set aside for a big purchase. Negative amounts take it back.
create table public.purchase_savings (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.purchase_plans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount_cents bigint not null check (amount_cents <> 0),
  saved_on date not null,
  created_at timestamptz not null default now()
);
create index purchase_savings_plan_idx on public.purchase_savings (plan_id);

-- "Reserva para imprevistos": one per person (meu) and one per couple (nosso).
create table public.purchase_reserves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  space text not null check (space in ('meu', 'nosso')),
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  target_cents bigint check (target_cents is null or target_cents > 0),
  monthly_cents bigint check (monthly_cents is null or monthly_cents > 0),
  updated_at timestamptz not null default now(),
  check ((space = 'nosso') = (household_id is not null))
);
create unique index purchase_reserves_meu_idx on public.purchase_reserves (owner_id) where space = 'meu';
create unique index purchase_reserves_nosso_idx on public.purchase_reserves (household_id) where space = 'nosso';

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  space text not null check (space in ('meu', 'nosso')),
  kind text not null check (kind in ('market', 'diverse')),
  name text not null check (char_length(trim(name)) between 1 and 80),
  note text check (note is null or char_length(note) <= 120),
  plan_id uuid references public.purchase_plans(id) on delete set null,
  budget_cents bigint check (budget_cents is null or budget_cents > 0),
  -- Modo surpresa: the partner does not see the list at all (no "hidden" marker either).
  hidden_from uuid references public.profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'done')),
  -- The bank debit the list was linked to ("Ligar débito à lista").
  transaction_user_id uuid,
  transaction_id uuid,
  paid_cents bigint check (paid_cents is null or paid_cents > 0),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((space = 'nosso') = (household_id is not null)),
  check (hidden_from is null or (space = 'nosso' and hidden_from <> owner_id)),
  check ((transaction_id is null) = (transaction_user_id is null)),
  foreign key (transaction_user_id, transaction_id) references public.transactions(user_id, id) on delete set null (transaction_user_id, transaction_id)
);
create index shopping_lists_owner_idx on public.shopping_lists (owner_id, status) where space = 'meu';
create index shopping_lists_household_idx on public.shopping_lists (household_id, status) where space = 'nosso';

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  quantity text check (quantity is null or char_length(quantity) <= 40),
  section text check (section is null or char_length(section) <= 40),
  estimate_cents bigint check (estimate_cents is null or estimate_cents > 0),
  url text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  note text check (note is null or char_length(note) <= 80),
  -- Mercado: todo → cart → bought. Diversas: todo → bought | gift.
  status text not null default 'todo' check (status in ('todo', 'cart', 'bought', 'gift')),
  added_by uuid not null references public.profiles(id) on delete restrict,
  bought_by uuid references public.profiles(id) on delete set null,
  bought_at timestamptz,
  price_cents bigint check (price_cents is null or price_cents > 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopping_list_items_list_idx on public.shopping_list_items (list_id, position);

-- Debits that paid for a plan (the month's shopping, a weekly market, the big purchase).
-- The amount and date are copied so the partner sees them without reading the other's account.
create table public.purchase_charges (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.purchase_plans(id) on delete cascade,
  list_id uuid references public.shopping_lists(id) on delete set null,
  user_id uuid not null,
  transaction_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  charged_on date not null,
  merchant text check (merchant is null or char_length(merchant) <= 120),
  created_at timestamptz not null default now(),
  unique (transaction_id),
  foreign key (user_id, transaction_id) references public.transactions(user_id, id) on delete cascade
);
create index purchase_charges_plan_idx on public.purchase_charges (plan_id, charged_on desc);

create trigger purchase_plans_updated_at before update on public.purchase_plans
  for each row execute function public.set_updated_at();
create trigger shopping_lists_updated_at before update on public.shopping_lists
  for each row execute function public.set_updated_at();
create trigger shopping_list_items_updated_at before update on public.shopping_list_items
  for each row execute function public.set_updated_at();

-- Who sees a row of a space, evaluated as the caller.
create or replace function public.can_see_space(p_owner uuid, p_household uuid, p_space text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())
    or (p_space = 'nosso' and exists (
      select 1 from public.household_members where household_id = p_household and user_id = (select auth.uid())
    ));
$$;
revoke all on function public.can_see_space(uuid, uuid, text) from public, anon;
grant execute on function public.can_see_space(uuid, uuid, text) to authenticated, service_role;

alter table public.purchase_plans enable row level security;
alter table public.purchase_links enable row level security;
alter table public.purchase_link_prices enable row level security;
alter table public.purchase_savings enable row level security;
alter table public.purchase_reserves enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;
alter table public.purchase_charges enable row level security;
alter table public.purchase_plans force row level security;
alter table public.purchase_links force row level security;
alter table public.purchase_link_prices force row level security;
alter table public.purchase_savings force row level security;
alter table public.purchase_reserves force row level security;
alter table public.shopping_lists force row level security;
alter table public.shopping_list_items force row level security;
alter table public.purchase_charges force row level security;

create policy purchase_plans_select on public.purchase_plans for select to authenticated
  using ((select public.can_see_space(owner_id, household_id, space)));
create policy purchase_reserves_select on public.purchase_reserves for select to authenticated
  using ((select public.can_see_space(owner_id, household_id, space)));
create policy purchase_links_select on public.purchase_links for select to authenticated
  using (exists (select 1 from public.purchase_plans p where p.id = plan_id));
create policy purchase_link_prices_select on public.purchase_link_prices for select to authenticated
  using (exists (select 1 from public.purchase_links l where l.id = link_id));
create policy purchase_savings_select on public.purchase_savings for select to authenticated
  using (exists (select 1 from public.purchase_plans p where p.id = plan_id));
create policy purchase_charges_select on public.purchase_charges for select to authenticated
  using (exists (select 1 from public.purchase_plans p where p.id = plan_id));
create policy shopping_lists_select on public.shopping_lists for select to authenticated
  using (
    owner_id = (select auth.uid())
    or ((select public.can_see_space(owner_id, household_id, space)) and hidden_from is distinct from (select auth.uid()))
  );
create policy shopping_list_items_select on public.shopping_list_items for select to authenticated
  using (exists (select 1 from public.shopping_lists l where l.id = list_id));

revoke all on public.purchase_plans, public.purchase_links, public.purchase_link_prices, public.purchase_savings,
  public.purchase_reserves, public.shopping_lists, public.shopping_list_items, public.purchase_charges
  from public, anon, authenticated;
grant select on public.purchase_plans, public.purchase_links, public.purchase_link_prices, public.purchase_savings,
  public.purchase_reserves, public.shopping_lists, public.shopping_list_items, public.purchase_charges
  to authenticated;
grant all on public.purchase_plans, public.purchase_links, public.purchase_link_prices, public.purchase_savings,
  public.purchase_reserves, public.shopping_lists, public.shopping_list_items, public.purchase_charges
  to service_role;

commit;
