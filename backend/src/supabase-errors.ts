import type { PostgrestError } from '@supabase/supabase-js'
import { HttpError, unauthorized } from './validation.js'

// Нарушения CHECK, NOT NULL и форматов значений: клиент прислал данные, которые база не приняла.
const invalidValueCodes = new Set(['23514', '23502', '22P02', '22007', '22008', '22003', '22P05'])

// Переводит ожидаемые ошибки PostgREST в безопасные ответы. SQL, текст и детали базы клиенту не уходят.
// Всё неизвестное (в том числе 42501 — отказ RLS при собственной вставке) остаётся 500.
export function mapSupabaseError(error: PostgrestError): Error {
  if (error.code === '23503') {
    const aboutCategory = `${error.message} ${error.details ?? ''}`.includes('category_id')
    return new HttpError(400, 'VALIDATION_ERROR', 'Связанная запись не найдена',
      aboutCategory ? { category: 'Такой категории нет в справочнике' } : undefined)
  }
  if (invalidValueCodes.has(error.code)) {
    return new HttpError(400, 'VALIDATION_ERROR', 'Данные не прошли проверку базы')
  }
  if (error.code === '23505') return new HttpError(409, 'CONFLICT', 'Такая запись уже существует')
  // PostgREST сам отклонил JWT (истёк между проверкой и запросом, неверная подпись).
  if (error.code === 'PGRST301' || error.code === 'PGRST303') return unauthorized()
  // В журнал попадает только код: в тексте ошибки базы могут быть значения из запроса.
  return new Error(`Supabase отклонил запрос, код ${error.code || 'нет кода'}`)
}
