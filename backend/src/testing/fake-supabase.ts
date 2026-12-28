// Фиктивный HTTP-сервер Supabase для тестов: /auth/v1/user и /rest/v1/transactions.
// Backend ходит к нему настоящим supabase-js по сети, внутренние функции не подменяются.
import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import type { AddressInfo } from 'node:net'

export type RecordedRequest = {
  method: string
  path: string
  query: URLSearchParams
  authorization: string | undefined
  apikey: string | undefined
  body: unknown
}

export type FakeRow = { id: string; type: string; amount: number; date: string }

type Reply = { status: number; body: unknown }

export class FakeSupabase {
  readonly publishableKey = 'sb_publishable_test_key'
  // token → id пользователя; неизвестный токен получает 403 bad_jwt, как от GoTrue.
  users = new Map<string, string>()
  // Строки каждого пользователя: RLS эмулируется выборкой по токену.
  rows = new Map<string, FakeRow[]>()
  requests: RecordedRequest[] = []
  // Задержка ответа Auth и REST для токена: проверка параллельных запросов.
  authDelay = new Map<string, number>()
  restDelay = new Map<string, number>()
  maxRows = 1000
  // Если задано — ответ Auth вместо проверки токена (5xx, 429).
  authFailure: Reply | null = null
  // Если задано — ответ REST на вставку (ошибки PostgreSQL/PostgREST).
  insertFailure: Reply | null = null
  private server = http.createServer((request, response) => void this.handle(request, response))
  url = ''

  async start() {
    this.server.listen(0, '127.0.0.1')
    await once(this.server, 'listening')
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  async stop() {
    this.server.close()
    this.server.closeAllConnections()
    await once(this.server, 'close')
  }

  reset() {
    this.requests = []
    this.authDelay.clear()
    this.restDelay.clear()
    this.authFailure = null
    this.insertFailure = null
    this.maxRows = 1000
  }

  private async handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', this.url)
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const text = Buffer.concat(chunks).toString('utf8')
    const authorization = request.headers.authorization
    const token = authorization?.replace(/^Bearer /, '') ?? ''
    this.requests.push({
      method: request.method ?? '', path: url.pathname, query: url.searchParams, authorization,
      apikey: request.headers.apikey as string | undefined, body: text ? JSON.parse(text) : undefined,
    })

    const send = async ({ status, body }: Reply, delay = 0) => {
      if (delay) await sleep(delay)
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
    }

    if (request.headers.apikey !== this.publishableKey) return send({ status: 401, body: { message: 'Invalid API key' } })

    if (url.pathname === '/auth/v1/user') {
      if (this.authFailure) return send(this.authFailure)
      const userId = this.users.get(token)
      if (!userId) return send({ status: 403, body: { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' } })
      return send({ status: 200, body: { id: userId, aud: 'authenticated', role: 'authenticated' } },
        this.authDelay.get(token))
    }

    if (url.pathname === '/rest/v1/transactions') {
      const userId = this.users.get(token)
      if (!userId) return send({ status: 401, body: { code: 'PGRST301', message: 'JWT invalid' } })
      const delay = this.restDelay.get(token)
      if (request.method === 'POST') {
        if (this.insertFailure) return send(this.insertFailure, delay)
        const row = JSON.parse(text) as Record<string, unknown>
        // WITH CHECK: владелец новой строки должен совпадать с пользователем токена.
        if (row.owner_id !== userId) {
          return send({ status: 403, body: { code: '42501', message: 'new row violates row-level security policy' } })
        }
        const { owner_id: _owner, ...fields } = row
        return send({ status: 201, body: {
          id: `row-of-${userId}`, ...fields, categories: { id: fields.category_id, name: 'Категория' },
        } }, delay)
      }
      const [, from] = /^gte\.(.+)$/.exec(url.searchParams.getAll('date')[0] ?? '') ?? []
      const [, to] = /^lte\.(.+)$/.exec(url.searchParams.getAll('date')[1] ?? '') ?? []
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Math.min(Number(url.searchParams.get('limit') ?? Infinity), this.maxRows)
      const rows = (this.rows.get(userId) ?? [])
        .filter(row => row.date >= from && row.date <= to)
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(offset, offset + limit)
        .map(({ type, amount, date }) => ({ type, amount, date }))
      return send({ status: 200, body: rows }, delay)
    }

    return send({ status: 404, body: { message: 'not found' } })
  }
}
