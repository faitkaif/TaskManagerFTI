// Общие для всех маршрутов ошибка HTTP и проверка календарной даты.
export type FieldErrors = Record<string, string>

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: FieldErrors) {
    super(message)
  }
}

// Один ответ для отсутствующего, поддельного, истёкшего токена и удалённого пользователя:
// клиенту не нужно знать, какая проверка не прошла.
export function unauthorized() {
  return new HttpError(401, 'UNAUTHORIZED', 'Требуется вход: сессия отсутствует или истекла')
}

// Ошибки полей собираются в Map: имя «__proto__» из чужого JSON не изменит прототип объекта.
export function throwIfFieldErrors(errors: Map<string, string>, message: string) {
  if (errors.size > 0) throw new HttpError(400, 'VALIDATION_ERROR', message, Object.fromEntries(errors))
}

// Реальная календарная дата: 2026-02-30 не проходит.
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}
