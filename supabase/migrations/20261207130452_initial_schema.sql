begin;

create table public.categories (
  id text primary key check (id = btrim(id) and id <> ''),
  name text not null unique check (name = btrim(name) and name <> '')
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null references public.categories(id) on update cascade on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 100),
  description text not null default '',
  amount numeric not null check (amount > 0 and amount < 'Infinity'::numeric),
  type text not null check (type in ('expense', 'income')),
  date date not null,
  payment_method text not null check (payment_method in ('card', 'cash', 'transfer')),
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.transactions enable row level security;
revoke all on table public.categories, public.transactions from public, anon, authenticated;
grant select on table public.categories to anon, authenticated;
create policy "Чтение справочника категорий" on public.categories
  for select to anon, authenticated using (true);

commit;
