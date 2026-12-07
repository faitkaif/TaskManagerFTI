insert into public.categories (id, name) values
  ('groceries', 'Продукты'),
  ('salary', 'Заработная плата'),
  ('internet', 'Связь и интернет'),
  ('transport', 'Транспорт'),
  ('freelance', 'Подработка'),
  ('cafe', 'Кафе')
on conflict (id) do update set name = excluded.name;
