begin;

alter table public.transactions alter column owner_id set default auth.uid();
revoke all on table public.transactions from public, anon, authenticated;
grant select, insert, update, delete on table public.transactions to authenticated;

create policy "transactions select own" on public.transactions for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "transactions insert own" on public.transactions for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "transactions update own" on public.transactions for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "transactions delete own" on public.transactions for delete to authenticated
  using (owner_id = (select auth.uid()));

create index transactions_owner_created_idx on public.transactions (owner_id, created_at desc);

commit;
