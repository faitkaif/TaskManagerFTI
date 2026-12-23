import type { Transaction } from '../types/transaction'

export type TransactionSummary = {
  income: number
  expense: number
  balance: number
}

function isSummary(value: unknown): value is TransactionSummary {
  if (!value || typeof value !== 'object') return false
  const { income, expense, balance } = value as Record<string, unknown>
  return [income, expense, balance].every(number => typeof number === 'number' && Number.isFinite(number))
}

function errorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object' || !('error' in payload)) return undefined
  const { error } = payload
  if (!error || typeof error !== 'object' || !('message' in error)) return undefined
  return typeof error.message === 'string' ? error.message : undefined
}

// Сводка за текущий месяц от собственного API (ЛР 8). Сервер получает только
// type, amount и date — без id, названий, owner_id и токена.
export async function getTransactionSummary(items: Transaction[], signal: AbortSignal): Promise<TransactionSummary> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
  if (!apiBaseUrl) {
    throw new Error('API сводки не настроен: укажите VITE_API_BASE_URL в frontend/.env.local и перезапустите Vite.')
  }

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/api/summary/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: items.map(({ type, amount, date }) => ({ type, amount, date })) }),
      signal,
    })
  } catch (error) {
    signal.throwIfAborted()
    // fetch падает без ответа: процесс остановлен, неверный адрес или CORS.
    throw new Error('API сводки недоступен. Проверьте, что backend запущен. Операции и формы продолжают работать.', { cause: error })
  }

  const payload: unknown = await response.json().catch(() => null)
  signal.throwIfAborted()
  if (response.status === 400) {
    throw new Error(`Сервер отклонил данные: ${errorMessage(payload) ?? 'неверный запрос'}`)
  }
  if (!response.ok) {
    throw new Error(`Ошибка API (${response.status}): ${errorMessage(payload) ?? 'неизвестная ошибка'}`)
  }
  const data = payload && typeof payload === 'object' && 'data' in payload ? payload.data : undefined
  if (!isSummary(data)) throw new Error('API вернул ответ в неожиданном формате.')
  return data
}
