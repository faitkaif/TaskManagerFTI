import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { localDate } from './summary.js'

const origin = 'http://localhost:5173'
let server: Server
let baseUrl = ''

before(async () => {
  server = createApp(origin).listen(0)
  await new Promise<void>(resolve => server.once('listening', () => resolve()))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(() => new Promise<void>(resolve => server.close(() => resolve())))

function postSummary(body: string, kind = 'transactions') {
  return fetch(`${baseUrl}/api/summary/${kind}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body,
  })
}

async function expectError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  const payload = await response.json() as { error: { code: string; message: string } }
  assert.equal(payload.error.code, code)
  assert.equal(typeof payload.error.message, 'string')
  assert.deepEqual(Object.keys(payload), ['error'])
}

const thisMonth = localDate(new Date())

test('GET /api/health', async () => {
  const response = await fetch(`${baseUrl}/api/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})

test('правильное тело — 200 и сводка за текущий месяц', async () => {
  const response = await postSummary(JSON.stringify({ items: [
    { type: 'income', amount: 1000, date: thisMonth },
    { type: 'expense', amount: 250.25, date: thisMonth },
    { type: 'expense', amount: 99, date: '2000-01-01' },
  ] }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { data: { income: 1000, expense: 250.25, balance: 749.75 } })
})

test('CORS разрешает только FRONTEND_ORIGIN', async () => {
  const allowed = await postSummary(JSON.stringify({ items: [] }))
  assert.equal(allowed.headers.get('access-control-allow-origin'), origin)
  const preflight = await fetch(`${baseUrl}/api/summary/transactions`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' },
  })
  assert.notEqual(preflight.headers.get('access-control-allow-origin'), 'http://evil.example')
})

test('неверные поля — 400 VALIDATION_ERROR', async () => {
  const bodies = [
    '[]', '{}', '{"items":"no"}',
    JSON.stringify({ items: [{ type: 'gift', amount: 1, date: thisMonth }] }),
    JSON.stringify({ items: [{ type: 'income', amount: 0, date: thisMonth }] }),
    JSON.stringify({ items: [{ type: 'income', amount: -5, date: thisMonth }] }),
    JSON.stringify({ items: [{ type: 'income', amount: '5', date: thisMonth }] }),
    JSON.stringify({ items: [{ type: 'income', amount: 5, date: '2026-02-30' }] }),
    JSON.stringify({ items: [{ type: 'income', amount: 5 }] }),
    JSON.stringify({ items: [null] }),
  ]
  for (const body of bodies) await expectError(await postSummary(body), 400, 'VALIDATION_ERROR')
})

test('битый JSON — 400 INVALID_JSON', async () => {
  await expectError(await postSummary('{"items": ['), 400, 'INVALID_JSON')
})

test('501 элемент — 400', async () => {
  const items = Array.from({ length: 501 }, () => ({ type: 'income', amount: 1, date: thisMonth }))
  await expectError(await postSummary(JSON.stringify({ items })), 400, 'VALIDATION_ERROR')
})

test('тело больше 100 КБ — 413', async () => {
  const body = JSON.stringify({ items: [], padding: 'x'.repeat(110 * 1024) })
  await expectError(await postSummary(body), 413, 'PAYLOAD_TOO_LARGE')
})

test('неизвестный kind и путь — 404', async () => {
  await expectError(await postSummary('{"items":[]}', 'tasks'), 404, 'NOT_FOUND')
  await expectError(await fetch(`${baseUrl}/api/unknown`), 404, 'NOT_FOUND')
  await expectError(await fetch(`${baseUrl}/api/summary/transactions`), 404, 'NOT_FOUND')
})
