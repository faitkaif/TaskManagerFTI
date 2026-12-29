# Публикация Expense Tracker (ЛР 10)

> **Статус: сайт ещё не опубликован.** Все адреса ниже — *планируемые*. Render даёт адрес
> `https://<имя-сервиса>.onrender.com`, если имя свободно. Если адрес получится другим, см. раздел
> «Если Render выдал другой адрес».

| Что | Планируемый адрес |
|---|---|
| Сайт (frontend) | `https://expense-tracker-pleshkan.onrender.com` |
| Node API | `https://expense-tracker-pleshkan-api.onrender.com` |
| Проверка API | `https://expense-tracker-pleshkan-api.onrender.com/api/health` → `{"status":"ok"}` |

Оба сервиса описаны в файле [`render.yaml`](../render.yaml) в корне репозитория (Render Blueprint).
Базу и вход даёт тот же проект Supabase, что и при разработке.

## 1. Что где работает

| Сервис | Тип в Render | Рабочая папка | Сборка | Запуск / публикация |
|---|---|---|---|---|
| `expense-tracker-pleshkan-api` | Web Service, Node, Free, Frankfurt | `backend` | `npm ci --include=dev && npm run build` | `npm start` (это `node dist/index.js`), проверка `/api/health` |
| `expense-tracker-pleshkan` | Static Site | `frontend` | `npm ci --include=dev && npm run build` | папка `dist` (в `render.yaml` — `./dist`, путь считается от рабочей папки) |

`--include=dev` нужен потому, что TypeScript и типы лежат в `devDependencies`, а при `NODE_ENV=production`
обычный `npm ci` их не ставит и сборка падает.

## 2. Переменные

Значения ключей в Git не хранятся. В `render.yaml` у них стоит `sync: false`: Render спросит их при создании.

**API (`expense-tracker-pleshkan-api`)** — читаются при запуске процесса:

| Имя | Значение |
|---|---|
| `NODE_VERSION` | `24.21.0` (уже в `render.yaml`) |
| `NODE_ENV` | `production` (уже в `render.yaml`) |
| `FRONTEND_ORIGIN` | `https://expense-tracker-pleshkan.onrender.com` — без пути и без `/` в конце |
| `SUPABASE_URL` | Project URL из Supabase → Project Settings → API (вводите сами) |
| `SUPABASE_PUBLISHABLE_KEY` | publishable key `sb_publishable_…` (вводите сами) |
| `PORT` | **не задавать**: его выдаёт Render. Сервер слушает `HOST`, по умолчанию `0.0.0.0` |

**Сайт (`expense-tracker-pleshkan`)** — подставляются во время сборки и попадают в JavaScript:

| Имя | Значение |
|---|---|
| `NODE_VERSION` | `24.21.0` |
| `VITE_API_BASE_URL` | `https://expense-tracker-pleshkan-api.onrender.com` — без `/api` и без `/` в конце |
| `VITE_SUPABASE_URL` | тот же Project URL, что у API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | тот же publishable key |

Secret key (`sb_secret_…`) и `service_role` не нужны никуда. Backend при таком ключе не запустится.

## 3. Подготовить базу Supabase

Делается один раз, в Supabase → SQL Editor, строго по порядку. Каждый файл скопировать целиком и нажать Run.

1. `supabase/migrations/20261207130452_initial_schema.sql` — таблицы, CHECK, UNIQUE, RLS, чтение справочника.
2. `supabase/migrations/20261207160000_transactions_owner_policies.sql` — владелец по умолчанию, права и политики «только свои строки».
3. `supabase/migrations/20261223120000_transactions_category_fk_filters.sql` — связь с категорией и индексы фильтров.
4. `supabase/seed.sql` — шесть категорий справочника (можно запускать повторно).

Если миграции уже применялись в ЛР 5–7, повторно их не запускайте: первая упадёт на `create table`.
Демонстрационные личные операции не импортируйте и пользователей в `auth.users` руками не добавляйте.

**Проверка (только чтение, ничего не меняет).** Вставьте в SQL Editor:

```sql
select 'таблицы categories и transactions' as проверка,
  count(*) = 2 as ok
  from information_schema.tables
  where table_schema = 'public' and table_name in ('categories', 'transactions')
union all
select 'RLS включён на обеих таблицах',
  count(*) filter (where c.relrowsecurity) = 2
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('categories', 'transactions')
union all
select 'миграция 1: политика чтения справочника',
  count(*) = 1
  from pg_policies where schemaname = 'public' and tablename = 'categories'
union all
select 'миграция 2: четыре политики владельца',
  count(*) = 4
  from pg_policies where schemaname = 'public' and tablename = 'transactions'
    and policyname in ('transactions select own', 'transactions insert own',
                       'transactions update own', 'transactions delete own')
union all
select 'миграция 2: owner_id по умолчанию auth.uid()',
  bool_and(column_default like '%auth.uid()%')
  from information_schema.columns
  where table_schema = 'public' and table_name = 'transactions' and column_name = 'owner_id'
union all
select 'миграция 2: индекс transactions_owner_created_idx',
  count(*) = 1
  from pg_indexes where schemaname = 'public' and indexname = 'transactions_owner_created_idx'
union all
select 'миграции 1 и 3: FK transactions_category_id_fkey (on delete restrict)',
  count(*) = 1
  from pg_constraint
  where conname = 'transactions_category_id_fkey' and contype = 'f' and confdeltype = 'r'
union all
select 'миграция 3: индексы фильтров',
  count(*) = 2
  from pg_indexes where schemaname = 'public'
    and indexname in ('transactions_owner_type_idx', 'transactions_category_id_idx')
union all
select 'seed: шесть категорий',
  count(*) = 6
  from public.categories
  where id in ('groceries', 'salary', 'internet', 'transport', 'freelance', 'cafe');
```

Во всех девяти строках в столбце `ok` должно быть `true`.

## 4. Создать сервисы в Render через Blueprint

1. Закоммитьте и отправьте в GitHub ветку `main` с файлом `render.yaml`.
2. В Render: **New → Blueprint**, выберите репозиторий. Render прочитает `render.yaml` и покажет два сервиса.
3. Render попросит значения для `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_PUBLISHABLE_KEY`. Вставьте Project URL и publishable key.
4. Нажмите **Deploy Blueprint** и дождитесь, пока у обоих сервисов статус станет **Live**.
5. Проверьте, какие адреса показал Render у каждого сервиса. Совпадают с планируемыми — идите дальше.
   Не совпадают — раздел 6.
6. Откройте `https://expense-tracker-pleshkan-api.onrender.com/api/health`: должно быть `{"status":"ok"}`.

**SPA fallback** уже настроен в `render.yaml`: правило rewrite `/*` → `/index.html`. Файлы, которые реально
есть в `dist` (JS, CSS, иконки), Render отдаёт как есть, а любой другой путь, например `/transactions/123`,
получает `index.html`, и страницу показывает React Router. Проверить: в Render → сайт → **Redirects/Rewrites**.

## 5. Настроить вход Supabase для публичного адреса

Supabase → **Authentication → URL Configuration**:

- **Site URL:** `https://expense-tracker-pleshkan.onrender.com`
- **Redirect URLs** (добавить, локальный оставить для разработки):
  - `https://expense-tracker-pleshkan.onrender.com/**`
  - `http://localhost:5173/**`

Без этого письмо подтверждения регистрации ведёт на `localhost`. Подтверждение email не отключайте.

## 6. Если Render выдал другой адрес

Например, имя занято и сайт получил `https://expense-tracker-pleshkan-abcd.onrender.com`.

1. API → Environment: поменять `FRONTEND_ORIGIN` на настоящий адрес сайта (без `/` в конце). Render перезапустит API.
2. Сайт → Environment: поменять `VITE_API_BASE_URL` на настоящий адрес API.
3. Сайт → **Manual Deploy → Clear build cache & deploy**. Без новой сборки старый адрес останется в JavaScript.
4. Supabase → URL Configuration: поменять Site URL и Redirect URL на настоящий адрес сайта.
5. Исправить адреса в `render.yaml` и в этом файле и закоммитить, чтобы Git совпадал с настройками.

## 7. Бесплатный сервер засыпает

Бесплатный Web Service в Render останавливается примерно после 15 минут без запросов. Первый запрос после
этого ждёт запуска около минуты; сайт в это время покажет «Backend недоступен» для создания и сводки.
Перед демонстрацией откройте `/api/health` и дождитесь `{"status":"ok"}`. Static Site не засыпает.

## 8. Smoke-проверка после каждого deploy

1. `/api/health` по HTTPS → `{"status":"ok"}`.
2. Главная страница сайта открывается, в DevTools → Console нет ошибок.
3. Открыть напрямую `https://expense-tracker-pleshkan.onrender.com/transactions` и нажать F5 — страница приложения, не 404 Render.
4. Войти, создать операцию: в Network `POST https://expense-tracker-pleshkan-api.onrender.com/api/transactions` → 201.
5. Открыть «Сводка»: `GET …/api/summary?from=…&to=…` → 200.
6. Ни в одном запросе нет `localhost`.

## 9. Сценарий демонстрации (чистый сеанс)

Приватное окно или новый профиль браузера, никаких сохранённых токенов.

1. Открыть сайт и сразу внутренний адрес (`/transactions`) — без входа попросит войти.
2. Зарегистрировать новый аккаунт, подтвердить email по ссылке из письма (она ведёт на публичный сайт), войти.
3. Создать операцию, показать в Network `POST` к Node API и ответ 201.
4. F5 — запись на месте. Открыть карточку, изменить сумму, сохранить.
5. Сменить категорию (связь со справочником) и применить два фильтра: тип и категорию/поиск.
6. Открыть «Сводка», сверить 2–3 числа с записями.
7. В другом приватном окне войти вторым аккаунтом: своих записей первого он не видит.
8. Удалить запись, выйти, открыть внутренний адрес — снова требует входа.
9. Повторить основной путь с телефона или другого компьютера.

## 10. Частые ошибки

| Признак | Причина и что делать |
|---|---|
| API: 502 или deploy не завершается | Посмотреть Logs. Сборка: есть ли `--include=dev`. Запуск: `Ошибка конфигурации: …` — не задана переменная или `FRONTEND_ORIGIN` с путём/`/` в конце. `PORT` не задавать руками |
| Сайт открывается, F5 на `/transactions/…` даёт 404 | Нет правила rewrite `/*` → `/index.html` |
| Запросы идут на `localhost:3000` | `VITE_API_BASE_URL` не задан или изменён без пересборки — Clear build cache & deploy |
| В Console ошибка CORS | `FRONTEND_ORIGIN` не совпадает с адресом сайта точь-в-точь (схема, хост, без `/`) |
| Письмо подтверждения ведёт на localhost | Обновить Site URL и Redirect URLs в Supabase, зарегистрироваться заново |
| После входа API отвечает 401 | У сайта и API разные проекты Supabase — сверить `SUPABASE_URL` и `VITE_SUPABASE_URL` |
| Первый запрос долго висит | Бесплатный сервер просыпается (раздел 7) |
