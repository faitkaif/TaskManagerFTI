import test, { after, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { FakeSupabase, type FakeRow } from './testing/fake-supabase.js'

const origin = 'http://localhost:5173'
const tokenA = 'token-user-a'
const tokenB = 'token-user-b'
const userA = '00000000-0000-4000-8000-00000000000a'
const userB = '00000000-0000-4000-8000-00000000000b'
const fake = new FakeSupabase()
const servers: Server[] = []
let baseUrl = ''

async function listen(supabaseUrl: string) {
  const server = createApp({ frontendOrigin: origin, supabaseUrl, supabasePublishableKey: fake.publishableKey }).listen(0)
  servers.push(server)
  await once(server, 'listening')
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

before(async () => {
  await fake.start()
  fake.users.set(tokenA, userA)
  fake.users.set(tokenB, userB)
  baseUrl = await listen(fake.url)
})

after(async () => {
  for (const server of servers) {
    server.close()
    await once(server, 'close')
  }
  await fake.stop()
})

beforeEach(() => fake.reset())

const validBody = {
  title: '  Обед в кафе  ', description: ' Суп ', amount: 450.5, type: 'expense',
  category: 'cafe', date: '2026-12-15', paymentMethod: 'card',
}

function post(body: unknown, token: string | null = tokenA, raw?: string) {
  return fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...token !== null && { Authorization: `Bearer ${token}` } },
    body: raw ?? JSON.stringify(body),
  })
}

function summary(query: string, token: string | null = tokenA) {
  return fetch(`${baseUrl}/api/summary${query}`, token === null ? {} : { headers: { Authorization: `Bearer ${token}` } })
}

type ErrorPayload = { error: { code: string; message: string; fields?: Record<string, string> } }

async function expectError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  const payload = await response.json() as ErrorPayload
  assert.deepEqual(Object.keys(payload), ['error'])
  assert.equal(payload.error.code, code)
  assert.equal(typeof payload.error.message, 'string')
  assert.ok(!JSON.stringify(payload).includes('stack') && !JSON.stringify(payload).includes('    at '))
  return payload.error
}

function restCalls() {
  return fake.requests.filter(request => request.path === '/rest/v1/transactions')
}

test('GET /api/health без токена', async () => {
  const response = await fetch(`${baseUrl}/api/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})

test('нет, пустой или неверный токен — одинаковый 401 без stack', async t => {
  const warn = t.mock.method(console, 'warn', () => {})
  const headerVariants = [undefined, 'Bearer ', 'Bearer    ', 'Basic dXNlcjpwYXNz', tokenA, 'Bearer a b', 'Bearer forged-token']
  const messages = new Set<string>()
  for (const header of headerVariants) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (header !== undefined) headers.Authorization = header
    const created = await fetch(`${baseUrl}/api/transactions`, { method: 'POST', headers, body: JSON.stringify(validBody) })
    messages.add((await expectError(created, 401, 'UNAUTHORIZED')).message)
    const loaded = await fetch(`${baseUrl}/api/summary?from=2026-12-01&to=2026-12-31`, { headers })
    messages.add((await expectError(loaded, 401, 'UNAUTHORIZED')).message)
  }
  assert.equal(messages.size, 1)
  // Без токена или с неверной схемой Auth даже не вызывается; поддельный токен проверяет Auth.
  assert.deepEqual(fake.requests.map(request => request.path), ['/auth/v1/user', '/auth/v1/user'])
  assert.equal(restCalls().length, 0)
  for (const call of warn.mock.calls) assert.ok(!String(call.arguments).includes('forged-token'))
})

test('без токена битый JSON не разбирается — сначала 401', async () => {
  await expectError(await post(null, null, '{"title": ['), 401, 'UNAUTHORIZED')
})

test('Auth недоступен (5xx, 429, нет соединения) — 500, а не 401', async t => {
  const error = t.mock.method(console, 'error', () => {})
  fake.authFailure = { status: 503, body: { message: 'unavailable' } }
  await expectError(await post(validBody), 500, 'INTERNAL_ERROR')
  fake.authFailure = { status: 429, body: { code: 429, error_code: 'over_request_rate_limit', msg: 'rate limit' } }
  await expectError(await summary('?from=2026-12-01&to=2026-12-31'), 500, 'INTERNAL_ERROR')
  fake.authFailure = null

  const closed = await listen('http://127.0.0.1:9')
  const response = await fetch(`${closed}/api/summary?from=2026-12-01&to=2026-12-31`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })
  await expectError(response, 500, 'INTERNAL_ERROR')
  assert.equal(restCalls().length, 0)
  assert.equal(error.mock.callCount(), 3)
  for (const call of error.mock.calls) assert.ok(!String(call.arguments).includes(tokenA))
})

test('POST — 201, владелец из getUser, токен и publishable key ушли в Supabase', async () => {
  const response = await post(validBody)
  assert.equal(response.status, 201)
  const payload = await response.json() as { data: Record<string, unknown> }
  assert.equal(payload.data.title, 'Обед в кафе')
  assert.deepEqual(payload.data.categories, { id: 'cafe', name: 'Категория' })

  const [insert] = restCalls()
  assert.equal(insert.method, 'POST')
  assert.equal(insert.authorization, `Bearer ${tokenA}`)
  assert.equal(insert.apikey, fake.publishableKey)
  assert.deepEqual(insert.body, {
    owner_id: userA, title: 'Обед в кафе', description: 'Суп', amount: 450.5, type: 'expense',
    category_id: 'cafe', date: '2026-12-15', payment_method: 'card',
  })
  assert.equal(insert.query.get('select'),
    'id,title,description,amount,type,category_id,date,payment_method,categories(id,name)')
})

test('POST без description — пустое описание', async () => {
  const { description: _omit, ...body } = validBody
  assert.equal((await post(body)).status, 201)
  assert.equal((restCalls()[0].body as Record<string, unknown>).description, '')
})

test('owner_id, id, created_at и любые лишние поля — 400 без обращения к базе', async () => {
  const extras: [string, string][] = [
    ['owner_id', `"${userB}"`], ['id', '"x"'], ['created_at', '"2026-01-01"'], ['ownerId', `"${userB}"`], ['__proto__', '{}'],
  ]
  for (const [name, value] of extras) {
    const raw = JSON.stringify(validBody).replace(/}$/, `,"${name}":${value}}`)
    const error = await expectError(await post(null, tokenA, raw), 400, 'VALIDATION_ERROR')
    assert.ok(error.fields && Object.hasOwn(error.fields, name), name)
    assert.deepEqual(Object.entries(error.fields), [[name, 'Поле не поддерживается']])
  }
  assert.equal(restCalls().length, 0)
})

test('каждое поле проверяется; ошибки собираются сразу', async () => {
  const invalid: [string, unknown][] = [
    ['title', '  ab  '], ['title', 'x'.repeat(101)], ['title', 5], ['title', undefined],
    ['description', 'x'.repeat(2001)], ['description', 7], ['description', null], ['description', ['a']],
    ['amount', 0], ['amount', -1], ['amount', '5'], ['amount', null], ['amount', undefined],
    ['type', 'gift'], ['type', undefined],
    ['category', ''], ['category', '   '], ['category', 5],
    ['date', '2026-02-30'], ['date', '2026-9-01'], ['date', '15.12.2026'], ['date', undefined],
    ['paymentMethod', 'crypto'], ['paymentMethod', undefined],
  ]
  for (const [name, value] of invalid) {
    const error = await expectError(await post({ ...validBody, [name]: value }), 400, 'VALIDATION_ERROR')
    assert.deepEqual(Object.keys(error.fields ?? {}), [name], `${name}=${JSON.stringify(value)}`)
  }
  // Граничные значения проходят: 3 и 100 символов (эмодзи — один символ), описание 2000.
  for (const title of ['abc', 'x'.repeat(100), '😀😀😀']) {
    assert.equal((await post({ ...validBody, title, description: 'y'.repeat(2000) })).status, 201)
  }
  const many = await expectError(await post({ title: '', amount: -1, date: '2026-02-30', owner_id: userB }), 400, 'VALIDATION_ERROR')
  assert.deepEqual(Object.keys(many.fields ?? {}).sort(),
    ['amount', 'category', 'date', 'owner_id', 'paymentMethod', 'title', 'type'])
  const notObject = await expectError(await post(null, tokenA, '[]'), 400, 'VALIDATION_ERROR')
  assert.equal(notObject.fields, undefined)
  // express.json в строгом режиме не принимает скаляры верхнего уровня.
  for (const body of ['null', '"text"', '5']) await expectError(await post(null, tokenA, body), 400, 'INVALID_JSON')
  const form = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST', body: 'title=abc',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${tokenA}` },
  })
  await expectError(form, 400, 'VALIDATION_ERROR')
})

test('битый JSON — 400 INVALID_JSON, тело больше 100 КБ — 413', async () => {
  await expectError(await post(null, tokenA, '{"title": ['), 400, 'INVALID_JSON')
  await expectError(await post({ ...validBody, description: 'x'.repeat(110 * 1024) }), 413, 'PAYLOAD_TOO_LARGE')
})

test('ошибки базы: 23503 → 400 с полем, CHECK → 400, 23505 → 409, остальное → 500 без деталей', async t => {
  const error = t.mock.method(console, 'error', () => {})
  const cases: [string, number, number, string][] = [
    ['23503', 409, 400, 'VALIDATION_ERROR'],
    ['23514', 400, 400, 'VALIDATION_ERROR'],
    ['22P02', 400, 400, 'VALIDATION_ERROR'],
    ['23505', 409, 409, 'CONFLICT'],
    ['PGRST301', 401, 401, 'UNAUTHORIZED'],
    ['42501', 403, 500, 'INTERNAL_ERROR'],
    ['XX000', 500, 500, 'INTERNAL_ERROR'],
  ]
  for (const [code, upstream, status, apiCode] of cases) {
    fake.insertFailure = { status: upstream, body: {
      code, message: 'insert violates constraint on category_id SECRET-DETAIL',
      details: 'Key (category_id)=(nope) is not present', hint: null,
    } }
    const response = await post(validBody)
    const text = await response.clone().text()
    const apiError = await expectError(response, status, apiCode)
    assert.ok(!text.includes('SECRET-DETAIL') && !text.includes(code), code)
    if (code === '23503') assert.deepEqual(apiError.fields, { category: 'Такой категории нет в справочнике' })
  }
  assert.equal(error.mock.callCount(), 2)
  for (const call of error.mock.calls) assert.ok(!String(call.arguments).includes('SECRET-DETAIL'))
})

function rowsFor(count: number, prefix: string): FakeRow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${String(index).padStart(5, '0')}`,
    type: index % 3 === 0 ? 'income' : 'expense',
    amount: 10.01 + (index % 7),
    date: `2026-12-${String(1 + (index % 31)).padStart(2, '0')}`,
  }))
}

function expected(rows: FakeRow[], from: string, to: string) {
  let income = 0
  let expense = 0
  let count = 0
  for (const row of rows) {
    if (row.date < from || row.date > to) continue
    count += 1
    if (row.type === 'income') income += Math.round(row.amount * 100)
    else expense += Math.round(row.amount * 100)
  }
  return { from, to, count, income: income / 100, expense: expense / 100, balance: (income - expense) / 100 }
}

test('GET /api/summary — расчёт на сервере, запрос с токеном пользователя', async () => {
  fake.rows.set(userA, [
    { id: 'a1', type: 'income', amount: 1000, date: '2026-12-01' },
    { id: 'a2', type: 'expense', amount: 0.1, date: '2026-12-31' },
    { id: 'a3', type: 'expense', amount: 0.2, date: '2026-12-31' },
    { id: 'a4', type: 'expense', amount: 99, date: '2027-01-01' },
    { id: 'a5', type: 'income', amount: 5, date: '2026-11-30' },
  ])
  const response = await summary('?from=2026-12-01&to=2026-12-31')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    data: { from: '2026-12-01', to: '2026-12-31', count: 3, income: 1000, expense: 0.3, balance: 999.7 },
  })
  const [first] = restCalls()
  assert.equal(first.authorization, `Bearer ${tokenA}`)
  assert.equal(first.query.get('select'), 'type,amount,date')
  assert.deepEqual(first.query.getAll('date'), ['gte.2026-12-01', 'lte.2026-12-31'])
  assert.equal(first.query.get('order'), 'id.asc')
  assert.equal(first.query.get('owner_id'), null)
})

test('сводка читает все страницы, даже если max-rows меньше 500', async () => {
  const rows = rowsFor(1234, 'p')
  fake.rows.set(userA, rows)
  const range = '?from=2026-12-01&to=2026-12-31'
  for (const [maxRows, pages] of [[1000, 4], [300, 6]]) {
    fake.reset()
    fake.maxRows = maxRows
    const response = await summary(range)
    assert.equal(response.status, 200)
    assert.deepEqual((await response.json() as { data: unknown }).data, expected(rows, '2026-12-01', '2026-12-31'))
    const offsets = restCalls().map(call => call.query.get('offset'))
    const expectedOffsets = Array.from({ length: pages }, (_, page) => String(Math.min(page * Math.min(maxRows, 500), 1234)))
    assert.deepEqual(offsets, expectedOffsets, `max-rows ${maxRows}`)
    assert.ok(restCalls().every(call => call.query.get('limit') === '500'))
  }
  const partial = await summary('?from=2026-12-10&to=2026-12-12')
  assert.deepEqual((await partial.json() as { data: unknown }).data, expected(rows, '2026-12-10', '2026-12-12'))
})

test('период проверяется: обе границы, from ≤ to, до 366 дней, повтор и мусор — 400', async () => {
  const cases: [string, string[]][] = [
    ['', ['from', 'to']],
    ['?from=2026-12-01', ['to']],
    ['?to=2026-12-01', ['from']],
    ['?from=2026-12-31&to=2026-12-01', ['to']],
    ['?from=2026-01-01&to=2027-01-02', ['to']],
    ['?from=2026-02-30&to=2026-03-01', ['from']],
    ['?from=2026-12-01&from=2026-12-02&to=2026-12-31', ['from']],
    ['?from=1&to=abc', ['from', 'to']],
    ['?from=2026-12-01&to=2026-12-31&owner_id=x', ['owner_id']],
    ['?from[x]=2026-12-01&to=2026-12-31', ['from', 'from[x]']],
  ]
  for (const [query, fields] of cases) {
    const error = await expectError(await summary(query), 400, 'VALIDATION_ERROR')
    assert.deepEqual(Object.keys(error.fields ?? {}).sort(), fields, query)
  }
  assert.equal(restCalls().length, 0)
  // Граница: ровно 366 дней (високосный 2024) и один день допустимы.
  assert.equal((await summary('?from=2024-01-01&to=2024-12-31')).status, 200)
  assert.equal((await summary('?from=2026-12-05&to=2026-12-05')).status, 200)
})

test('параллельные запросы A и B не смешивают контексты', async () => {
  fake.rows.set(userA, rowsFor(40, 'a'))
  fake.rows.set(userB, rowsFor(7, 'b').map(row => ({ ...row, amount: row.amount * 3 })))
  // Тот, кто первым прошёл Auth, последним получает ответ REST, и наоборот.
  fake.authDelay.set(tokenA, 40)
  fake.restDelay.set(tokenB, 40)
  const range = '?from=2026-12-01&to=2026-12-31'
  const jobs = Array.from({ length: 30 }, (_, index) => {
    const [token, user] = index % 2 === 0 ? [tokenA, userA] : [tokenB, userB]
    return index % 3 === 0
      ? post({ ...validBody, title: `Запись ${index}` }, token).then(async response => {
        assert.equal(response.status, 201)
        assert.equal((await response.json() as { data: { id: string } }).data.id, `row-of-${user}`)
      })
      : summary(range, token).then(async response => {
        assert.deepEqual((await response.json() as { data: unknown }).data,
          expected(fake.rows.get(user) ?? [], '2026-12-01', '2026-12-31'))
      })
  })
  await Promise.all(jobs)
  for (const call of restCalls()) {
    if (call.method !== 'POST') continue
    const owner = (call.body as { owner_id: string }).owner_id
    assert.equal(call.authorization, `Bearer ${owner === userA ? tokenA : tokenB}`)
  }
})

test('временный маршрут ЛР 8 удалён, неизвестный путь — 404', async () => {
  const body = JSON.stringify({ items: [] })
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` }
  await expectError(await fetch(`${baseUrl}/api/summary/transactions`, { method: 'POST', headers, body }), 404, 'NOT_FOUND')
  await expectError(await fetch(`${baseUrl}/api/unknown`), 404, 'NOT_FOUND')
})

test('CORS: preflight с Authorization только для FRONTEND_ORIGIN', async () => {
  const preflight = (from: string) => fetch(`${baseUrl}/api/transactions`, {
    method: 'OPTIONS',
    headers: { Origin: from, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
  })
  const allowed = await preflight(origin)
  assert.equal(allowed.headers.get('access-control-allow-origin'), origin)
  assert.equal(allowed.status, 204)
  assert.match(allowed.headers.get('access-control-allow-headers') ?? '', /Authorization/)
  assert.match(allowed.headers.get('access-control-allow-headers') ?? '', /Content-Type/)
  assert.equal(allowed.headers.get('access-control-allow-methods'), 'GET,POST')
  const denied = await preflight('http://evil.example')
  assert.notEqual(denied.headers.get('access-control-allow-origin'), 'http://evil.example')
})
