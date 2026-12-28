import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import type { SupabaseSettings } from './config.js'
import { authOf, requireUser } from './auth.js'
import { createAuthClient, userClientFactory } from './supabase.js'
import { mapSupabaseError } from './supabase-errors.js'
import { parseCreateTransaction } from './transaction-input.js'
import { parseSummaryRange } from './summary-range.js'
import { loadSummaryItems } from './summary-loader.js'
import { calculateTransactionSummary } from './summary.js'
import { HttpError } from './validation.js'

export type AppOptions = SupabaseSettings & {
  frontendOrigin: string
}

// Те же колонки, что выбирает frontend, — ответ POST сразу превращается в Transaction.
const transactionColumns = 'id, title, description, amount, type, category_id, date, payment_method, categories(id, name)'

// Создание приложения отделено от listen: тесты запускают его на случайном порту со своим Supabase.
export function createApp(options: AppOptions) {
  const app = express()
  const authenticate = requireUser(createAuthClient(options))
  const createUserClient = userClientFactory(options)
  // Тело читается только после проверки токена: без входа ответ 401, а не разбор JSON.
  const json = express.json({ limit: '100kb' })

  app.use(cors({
    origin: options.frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }))

  app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
  })

  // React → Node → Supabase: владелец — проверенный user.id, RLS WITH CHECK подтверждает совпадение.
  app.post('/api/transactions', authenticate, json, async (request, response) => {
    const input = parseCreateTransaction(request.body)
    const { token, userId } = authOf(response)
    const { data, error } = await createUserClient(token).from('transactions')
      .insert({
        owner_id: userId,
        title: input.title,
        description: input.description,
        amount: input.amount,
        type: input.type,
        category_id: input.category,
        date: input.date,
        payment_method: input.paymentMethod,
      })
      .select(transactionColumns)
      .single()
    if (error) throw mapSupabaseError(error)
    response.status(201).json({ data })
  })

  // Сервер сам загружает разрешённые RLS строки периода и считает показатели.
  app.get('/api/summary', authenticate, async (request, response) => {
    const range = parseSummaryRange(request.query)
    const items = await loadSummaryItems(createUserClient(authOf(response).token), range)
    response.status(200).json({ data: { ...range, ...calculateTransactionSummary(items, range) } })
  })

  app.use((_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден' } })
  })

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof HttpError) {
      const { status, code, message, fields } = error
      response.status(status).json({ error: fields ? { code, message, fields } : { code, message } })
      return
    }
    // Ошибки express.json: битый JSON и слишком большое тело.
    const type = error && typeof error === 'object' && 'type' in error ? error.type : undefined
    if (type === 'entity.parse.failed') {
      response.status(400).json({ error: { code: 'INVALID_JSON', message: 'Тело запроса не является корректным JSON' } })
      return
    }
    if (type === 'entity.too.large') {
      response.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Тело запроса больше 100 КБ' } })
      return
    }
    // В журнал — только имя и сообщение ошибки, без тела запроса и заголовков.
    console.error('Необработанная ошибка:', error instanceof Error ? `${error.name}: ${error.message}` : 'неизвестная ошибка')
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера' } })
  }
  app.use(handleError)

  return app
}
