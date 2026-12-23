import type { SummaryTransaction } from './summary.js'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

export const maxItems = 500

// Реальная календарная дата: 2026-02-30 не проходит.
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isSummaryTransaction(value: unknown): value is SummaryTransaction {
  if (!value || typeof value !== 'object') return false
  const { type, amount, date } = value as Record<string, unknown>
  return (type === 'expense' || type === 'income')
    && typeof amount === 'number' && Number.isFinite(amount) && amount > 0
    && isCalendarDate(date)
}

// TypeScript не проверяет JSON из сети: проверяем каждое поле во время выполнения.
// Лишние поля элементов не попадают дальше — копируем только нужные.
export function parseSummaryBody(value: unknown): SummaryTransaction[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Ожидается JSON-объект')
  }
  const items: unknown = (value as { items?: unknown }).items
  if (!Array.isArray(items) || items.length > maxItems) {
    throw new HttpError(400, 'VALIDATION_ERROR', `items должен быть массивом до ${maxItems} элементов`)
  }
  const result: SummaryTransaction[] = []
  for (const item of items) {
    if (!isSummaryTransaction(item)) {
      throw new HttpError(400, 'VALIDATION_ERROR',
        'Проверьте поля элементов: type — expense или income, amount — число больше 0, date — дата YYYY-MM-DD')
    }
    result.push({ type: item.type, amount: item.amount, date: item.date })
  }
  return result
}
