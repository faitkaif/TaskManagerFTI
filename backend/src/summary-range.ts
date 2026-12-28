import type { DateRange } from './summary.js'
import { isCalendarDate, throwIfFieldErrors } from './validation.js'

export const maxRangeDays = 366
const dayMs = 24 * 60 * 60 * 1000

// Query приходит строкой, массивом (повтор параметра) или отсутствует — проверяем всё во время выполнения.
export function parseSummaryRange(query: Record<string, unknown>): DateRange {
  const errors = new Map<string, string>()
  for (const name of Object.keys(query)) {
    if (name !== 'from' && name !== 'to') errors.set(name, 'Неизвестный параметр')
  }

  const range: Partial<DateRange> = {}
  for (const name of ['from', 'to'] as const) {
    const value = Object.hasOwn(query, name) ? query[name] : undefined
    if (value === undefined) errors.set(name, 'Укажите дату YYYY-MM-DD')
    else if (Array.isArray(value)) errors.set(name, 'Параметр указан несколько раз')
    else if (!isCalendarDate(value)) errors.set(name, 'Нужна существующая дата YYYY-MM-DD')
    else range[name] = value
  }

  const { from, to } = range
  if (from && to) {
    // Даты YYYY-MM-DD разбираются как полночь UTC, поэтому разница — целое число суток.
    const days = (Date.parse(to) - Date.parse(from)) / dayMs + 1
    if (days < 1) errors.set('to', 'Конец периода раньше начала')
    else if (days > maxRangeDays) errors.set('to', `Период не длиннее ${maxRangeDays} дней`)
  }

  throwIfFieldErrors(errors, 'Проверьте период сводки')
  return { from: from as string, to: to as string }
}
