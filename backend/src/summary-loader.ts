import type { SupabaseClient } from '@supabase/supabase-js'
import type { DateRange, SummaryTransaction } from './summary.js'
import { mapSupabaseError } from './supabase-errors.js'

export const summaryPageSize = 500

function toSummaryTransaction(row: unknown): SummaryTransaction {
  const { type, amount, date } = (row ?? {}) as Record<string, unknown>
  // numeric может прийти числом или строкой — принимаем оба вида.
  const value = typeof amount === 'string' ? Number(amount) : amount
  if ((type !== 'expense' && type !== 'income') || typeof value !== 'number' || !Number.isFinite(value)
    || typeof date !== 'string') {
    throw new Error('Supabase вернул строку сводки в неожиданном формате')
  }
  return { type, amount: value, date }
}

// Все строки периода, которые RLS разрешает текущему пользователю. Фильтра по owner_id нет:
// границу задаёт политика, а не параметр запроса. Сортировка по id делает страницы стабильными.
// max-rows проекта может быть меньше pageSize, поэтому смещение растёт на число реально
// полученных строк, а цикл останавливается только на пустой странице.
export async function loadSummaryItems(client: SupabaseClient, range: DateRange): Promise<SummaryTransaction[]> {
  const items: SummaryTransaction[] = []
  let offset = 0
  for (;;) {
    const { data, error } = await client.from('transactions')
      .select('type, amount, date')
      .gte('date', range.from)
      .lte('date', range.to)
      .order('id')
      .range(offset, offset + summaryPageSize - 1)
    if (error) throw mapSupabaseError(error)
    if (data.length === 0) return items
    for (const row of data) items.push(toSummaryTransaction(row))
    offset += data.length
  }
}
