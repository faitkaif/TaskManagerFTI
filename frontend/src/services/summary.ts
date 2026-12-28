import { apiFetch } from '../lib/api'

// Границы включительные, формат YYYY-MM-DD.
export type SummaryPeriod = {
  from: string
  to: string
}

export type TransactionSummary = SummaryPeriod & {
  count: number
  income: number
  expense: number
  balance: number
}

function isSummary(value: unknown): value is TransactionSummary {
  if (!value || typeof value !== 'object') return false
  const { from, to, count, income, expense, balance } = value as Record<string, unknown>
  return typeof from === 'string' && typeof to === 'string'
    && typeof count === 'number' && Number.isInteger(count) && count >= 0
    && [income, expense, balance].every(number => typeof number === 'number' && Number.isFinite(number))
}

// Сводку считает сервер по строкам БД, которые RLS разрешает этому пользователю (ЛР 9).
// Браузер передаёт только период; операции и готовые показатели не отправляются.
export async function getTransactionSummary(period: SummaryPeriod, accessToken: string, signal: AbortSignal) {
  const query = new URLSearchParams({ from: period.from, to: period.to })
  const data = await apiFetch<unknown>(`/api/summary?${query}`, accessToken, { signal })
  if (!isSummary(data) || data.from !== period.from || data.to !== period.to) {
    throw new Error('API вернул ответ в неожиданном формате.')
  }
  return data
}
