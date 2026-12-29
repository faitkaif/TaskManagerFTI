# API Expense Tracker (ЛР 9)

Пакет `backend/` (Express 5, TypeScript, `@supabase/supabase-js`). Адрес по умолчанию `http://localhost:3000`.
Все ответы — JSON. Успех приходит в конверте `{ "data": ... }` (кроме health), ошибка — всегда в конверте
`{ "error": { "code": "...", "message": "...", "fields": { ... } } }`, где `fields` есть только у ошибок конкретных полей.
Stack trace, SQL, тексты ошибок базы, тело запроса и токены в ответ и журнал не попадают.

Путь данных: **React → Node → Supabase**. Создание операции и сводка идут через API; чтение списка и карточки,
изменение и удаление по-прежнему выполняются браузером напрямую в Supabase под RLS (ЛР 6–7).

> **Удалено в ЛР 9.** Временный `POST /api/summary/:kind` из ЛР 8 (браузер присылал массив операций) больше
> не существует: `POST /api/summary/transactions` теперь отвечает `404 NOT_FOUND`. Сводку сервер считает сам по строкам БД.

## Авторизация

Защищённые маршруты требуют заголовок с access token текущей сессии Supabase:

```
Authorization: Bearer <access token>
```

1. Сервер проверяет форму заголовка (схема `Bearer`, непустой токен без пробелов внутри).
2. Вызывает Supabase Auth `getUser(token)` — сетевую проверку подписи, срока и существования пользователя.
   Payload JWT вручную не декодируется. Доверенный `user.id` берётся из ответа Auth.
3. Для запроса к данным создаётся **новый** клиент Supabase с publishable key и опцией `accessToken`, возвращающей
   JWT этого запроса. PostgreSQL видит роль `authenticated` и `auth.uid()` пользователя, RLS действует как в браузере.
   Общего изменяемого клиента, `setSession`, secret key и `service_role` нет.

Отсутствующий, поддельный, истёкший токен и удалённый пользователь дают одинаковый `401 UNAUTHORIZED`.
Если Supabase Auth недоступен (сеть, 5xx, 429), ответ — `500 INTERNAL_ERROR`, а не 401: пользователь не виноват.

## GET /api/health

Публичный, без токена. Значения окружения не возвращает.

```
200 { "status": "ok" }
```

## POST /api/transactions

Создаёт операцию текущего пользователя. Заголовки `Authorization: Bearer …`, `Content-Type: application/json`,
тело не больше 100 КБ. Тело читается только после проверки токена: без входа ответ 401 даже для битого JSON.

```json
{
  "title": "Обед в кафе",
  "description": "Бизнес-ланч",
  "amount": 450.5,
  "type": "expense",
  "category": "cafe",
  "date": "2026-12-15",
  "paymentMethod": "card"
}
```

| Поле | Правило |
|---|---|
| тело | JSON-объект; принимаются **только** поля ниже |
| `title` | строка; после обрезки пробелов 3–100 символов (эмодзи — один символ, как `char_length` в БД) |
| `description` | необязательное; строка, после обрезки до 2000 символов; отсутствует — пустая строка; `null` — ошибка |
| `amount` | число (не строка), конечное, больше 0 |
| `type` | `"expense"` или `"income"` |
| `category` | непустая строка — `id` категории из справочника (`cafe`, `salary`, …); существование проверяет FK |
| `date` | существующая календарная дата `YYYY-MM-DD` (`2026-02-30` отклоняется) |
| `paymentMethod` | `"card"`, `"cash"` или `"transfer"` |

`owner_id`, `id`, `created_at` и любые другие поля → `400` с `fields.<имя>: "Поле не поддерживается"`.
Владельца назначает сервер из проверенного `user.id`, а политика `WITH CHECK (owner_id = auth.uid())` подтверждает совпадение.
Ошибки всех полей возвращаются сразу.

Успех — `201` и созданная строка в формате select frontend (`id, title, description, amount, type, category_id, date,
payment_method, categories(id, name)`):

```json
{ "data": {
  "id": "1f0c…", "title": "Обед в кафе", "description": "Бизнес-ланч", "amount": 450.5, "type": "expense",
  "category_id": "cafe", "date": "2026-12-15", "payment_method": "card",
  "categories": { "id": "cafe", "name": "Кафе" }
} }
```

Ошибка полей:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Проверьте поля операции",
  "fields": { "title": "Название — строка от 3 до 100 символов", "owner_id": "Поле не поддерживается" } } }
```

## GET /api/summary?from=YYYY-MM-DD&to=YYYY-MM-DD

Доходы, расходы, баланс и число операций текущего пользователя за период. Заголовок `Authorization: Bearer …`.

| Параметр | Правило |
|---|---|
| `from`, `to` | оба обязательны, существующие даты `YYYY-MM-DD`, **включительно** |
| период | `from ≤ to`, не длиннее 366 дней (2024-01-01…2024-12-31 можно, 367 дней — нет) |
| прочее | повтор параметра (`from=…&from=…`) и любые другие параметры (`owner_id=…`) → 400 |

Сервер сам читает разрешённые RLS строки (`type, amount, date`, фильтр по `date`, без фильтра по владельцу)
страницами по 500 с сортировкой по `id`. Смещение растёт на число реально полученных строк, цикл заканчивается
только на пустой странице, поэтому лимит `max-rows` проекта (в Supabase по умолчанию 1000, может быть и меньше 500)
не обрезает сводку. Расчёт — та же чистая функция ЛР 8 (`calculateTransactionSummary`, суммы в копейках).

```
200 { "data": { "from": "2026-12-01", "to": "2026-12-31", "count": 2, "income": 50000, "expense": 450.5, "balance": 49549.5 } }
```

## Ошибки

| Код | `error.code` | Когда |
|---|---|---|
| 400 | `VALIDATION_ERROR` | тело не объект; неверные или лишние поля; неверный период (`fields`) |
| 400 | `VALIDATION_ERROR` | FK `23503`: категории нет в справочнике (`fields.category`) |
| 400 | `VALIDATION_ERROR` | база отклонила значение: CHECK `23514`, NOT NULL `23502`, формат `22P02`, `22007`, `22008`, `22003`, `22P05` |
| 400 | `INVALID_JSON` | синтаксически битый JSON или скаляр верхнего уровня (`null`, `5`) |
| 401 | `UNAUTHORIZED` | нет заголовка, не `Bearer`, пустой, поддельный или истёкший токен, пользователь удалён; PostgREST отклонил JWT (`PGRST301`, `PGRST303`) |
| 404 | `NOT_FOUND` | неизвестный путь или метод, в том числе удалённый `POST /api/summary/transactions` |
| 409 | `CONFLICT` | нарушение UNIQUE (`23505`) |
| 413 | `PAYLOAD_TOO_LARGE` | тело больше 100 КБ |
| 500 | `INTERNAL_ERROR` | Supabase Auth недоступен; отказ RLS при собственной вставке (`42501`); любая другая ошибка (в журнал — только код) |

Сообщение 401 одно для всех причин. Техническая причина (статус и код Auth) пишется в журнал без токена.

**409 сейчас недостижим.** В `public.transactions` нет UNIQUE-ограничений, кроме первичного ключа `id`, который
генерирует база: две одинаковые операции — нормальный случай для учёта расходов. Искусственный UNIQUE не добавлялся;
отображение `23505 → 409` оставлено для будущих ограничений и проверено тестом с фиктивным сервером.

## Правила в API и в БД

| Правило | API (`backend/src`) | БД (`supabase/migrations`) |
|---|---|---|
| владелец — текущий пользователь | `owner_id` не принимается, назначается из `getUser` | `default auth.uid()`, RLS `USING`/`WITH CHECK` |
| название 3–100 символов | `transaction-input.ts` | `check (char_length(btrim(title)) between 3 and 100)` |
| сумма > 0 и конечна | `transaction-input.ts` | `check (amount > 0 and amount < 'Infinity')` |
| тип и способ оплаты из списка | `transaction-input.ts` | `check (type in …)`, `check (payment_method in …)` |
| категория существует | непустая строка | FK `transactions_category_id_fkey` |
| описание до 2000 символов | `transaction-input.ts` | — (только API) |

## CORS и переменные

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `SUPABASE_URL` | — (обязательна) | Project URL Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | — (обязательна) | publishable key того же проекта; `sb_secret_…` и `service_role` отклоняются при старте |
| `PORT` | `3000` | порт API; на Render его задаёт платформа |
| `HOST` | `0.0.0.0` | сетевой интерфейс для `listen`; `127.0.0.1` — только этот компьютер |
| `FRONTEND_ORIGIN` | `http://localhost:5173`; при `NODE_ENV=production` обязательна | единственный origin, которому браузер позволит читать ответы; только схема, хост и порт, без пути и завершающего `/` |
| `NODE_ENV` | — | `production` на хостинге: включает обязательность `FRONTEND_ORIGIN` |

Без обязательных переменных процесс не стартует: `Ошибка конфигурации: не задан SUPABASE_URL; …` и код выхода 1.
Значение `FRONTEND_ORIGIN` с путём или `/` в конце тоже останавливает запуск. Публикация: [deployment.md](deployment.md).
Значения в сообщение не попадают.

Разрешены методы `GET`, `POST` и заголовки `Content-Type`, `Authorization`. Origin сравнивается точно: схема, хост и порт.
`http://localhost:4173` и `http://127.0.0.1:4173` — **разные** origin. CORS — правило для браузера, а не защита:
curl получает ответ всегда, поэтому защита — токен и RLS.

## Воспроизведение

```bash
cd backend
cp -n .env.example .env   # заполнить SUPABASE_URL и SUPABASE_PUBLISHABLE_KEY
npm ci
npm test                  # сборка + node:test: чистые функции и HTTP против фиктивного сервера Supabase
npm start
curl -s localhost:3000/api/health
curl -s -X POST localhost:3000/api/transactions -H 'Content-Type: application/json' -d '{}'        # 401
curl -s 'localhost:3000/api/summary?from=2026-12-01&to=2026-12-31' -H 'Authorization: Bearer abc'  # 401
curl -s -X POST localhost:3000/api/summary/transactions                                            # 404
```

С настоящим токеном (взять из своей сессии во время проверки и не сохранять в файлах и истории):

```bash
read -rs TOKEN            # вставить access token, он не появится на экране
curl -s -X POST localhost:3000/api/transactions -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Обед","amount":450.5,"type":"expense","category":"cafe","date":"2026-12-15","paymentMethod":"card"}'
curl -s "localhost:3000/api/summary?from=2026-12-01&to=2026-12-31" -H "Authorization: Bearer $TOKEN"
unset TOKEN
```
