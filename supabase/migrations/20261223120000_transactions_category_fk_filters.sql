begin;

-- ЛР 7: связь операции с публичным справочником категорий.
-- Ссылка только на существующую категорию; используемую категорию удалить нельзя,
-- переименование id категории каскадно обновляет операции.
alter table public.transactions
  drop constraint if exists transactions_category_id_fkey;

alter table public.transactions
  add constraint transactions_category_id_fkey
  foreign key (category_id) references public.categories(id)
  on update cascade on delete restrict;

-- Фильтр списка «тип операции» внутри строк владельца (RLS добавляет owner_id = auth.uid()).
create index if not exists transactions_owner_type_idx
  on public.transactions (owner_id, type);

-- Фильтр по категории и проверка RESTRICT при удалении/изменении категории.
create index if not exists transactions_category_id_idx
  on public.transactions (category_id);

commit;
