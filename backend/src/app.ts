import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import { calculateTransactionSummary, localDate } from './summary.js'
import { HttpError, parseSummaryBody } from './validation.js'

// Создание приложения отделено от listen: тесты запускают его на случайном порту.
export function createApp(frontendOrigin: string) {
  const app = express()

  app.use(cors({
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
  }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
  })

  // Временный маршрут ЛР 8: в ЛР 9 его заменит сводка по БД.
  app.post('/api/summary/:kind', (request, response) => {
    if (request.params.kind !== 'transactions') {
      throw new HttpError(404, 'NOT_FOUND', 'Вид сводки не найден')
    }
    const items = parseSummaryBody(request.body)
    const data = calculateTransactionSummary(items, localDate(new Date()))
    response.status(200).json({ data })
  })

  app.use((_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден' } })
  })

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof HttpError) {
      response.status(error.status).json({ error: { code: error.code, message: error.message } })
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
    // В журнал — только имя и сообщение ошибки, без тела запроса.
    console.error('Необработанная ошибка:', error instanceof Error ? `${error.name}: ${error.message}` : 'неизвестная ошибка')
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера' } })
  }
  app.use(handleError)

  return app
}
