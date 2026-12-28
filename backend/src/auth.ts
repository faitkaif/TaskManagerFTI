import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { unauthorized } from './validation.js'

// Проверенная личность текущего запроса. Живёт только в res.locals этого запроса.
export type AuthContext = {
  token: string
  userId: string
}

declare global {
  namespace Express {
    interface Locals {
      auth?: AuthContext
    }
  }
}

const bearer = /^Bearer +(\S+) *$/i

// Payload JWT не декодируется вручную: подпись, срок и существование пользователя проверяет
// Supabase Auth (getUser), доверенный user.id берётся из его ответа.
// 4xx от Auth (кроме 429) — токен не принят: 401. Сеть, 5xx и 429 — Auth недоступен: 500.
export function requireUser(authClient: SupabaseClient): RequestHandler {
  return async (request: Request, response: Response, next: NextFunction) => {
    const token = bearer.exec(request.get('authorization') ?? '')?.[1]
    if (!token) return next(unauthorized())

    const { data, error } = await authClient.auth.getUser(token)
    if (error) {
      const status = error.status ?? 0
      if (isAuthRetryableFetchError(error) || status === 429 || status < 400 || status >= 500) {
        throw new Error(`Supabase Auth недоступен (${error.name}, статус ${status || 'нет ответа'})`)
      }
      // Техническая причина в журнале без токена; клиенту — одинаковый 401.
      console.warn(`Токен отклонён Supabase Auth: ${error.name}, статус ${status}, код ${error.code ?? 'нет кода'}`)
      return next(unauthorized())
    }
    if (!data.user) return next(unauthorized())

    response.locals.auth = { token, userId: data.user.id }
    next()
  }
}

// Обработчик за requireUser получает контекст без проверок на undefined.
export function authOf(response: Response): AuthContext {
  const { auth } = response.locals
  if (!auth) throw new Error('Маршрут вызван без requireUser')
  return auth
}
