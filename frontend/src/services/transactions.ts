import { apiFetch } from '../lib/api'
import { getSupabase } from '../lib/supabase'
import type { Transaction, TransactionDraft, TransactionType } from '../types/transaction'

export type TransactionFilters = {
  query: string
  type: 'all' | TransactionType
  categoryId: 'all' | string
}

export const emptyTransactionFilters: TransactionFilters = { query: '', type: 'all', categoryId: 'all' }

export const maxQueryLength = 100

export function hasFilters(filters: TransactionFilters) {
  return filters.query !== '' || filters.type !== 'all' || filters.categoryId !== 'all'
}

// Один select для списка, карточки и перечитывания после записи.
const columns = 'id, title, description, amount, type, category_id, date, payment_method, categories(id, name)'

type TransactionRow = {
  id: string
  title: string
  description: string
  amount: number
  type: TransactionType
  category_id: string
  date: string
  payment_method: Transaction['paymentMethod']
  categories: { id: string; name: string } | null
}

// Строка из ответа Node API приходит по сети без типов: проверяем форму перед fromRow.
function isTransactionRow(value: unknown): value is TransactionRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.title === 'string' && typeof row.description === 'string'
    && (typeof row.amount === 'number' || typeof row.amount === 'string')
    && (row.type === 'expense' || row.type === 'income')
    && typeof row.category_id === 'string' && typeof row.date === 'string'
    && (row.payment_method === 'card' || row.payment_method === 'cash' || row.payment_method === 'transfer')
    && typeof row.categories === 'object'
}

function fromRow(row: TransactionRow): Transaction {
  if (!row.categories) throw new Error(`У операции ${row.id} нет связанной категории.`)
  return {
    id: row.id, title: row.title, description: row.description, amount: Number(row.amount),
    type: row.type, category: row.category_id, categoryName: row.categories.name,
    date: row.date, paymentMethod: row.payment_method,
  }
}

function toWrite(draft: TransactionDraft) {
  return {
    title: draft.title.trim(), description: draft.description.trim(), amount: draft.amount,
    type: draft.type, date: draft.date, category_id: draft.category, payment_method: draft.paymentMethod,
  }
}

function writeError(action: string, error: { code?: string; message: string }) {
  if (error.code === '23503') {
    return new Error(`${action}: выбранной категории нет в справочнике. Обновите справочник и выберите другую категорию.`)
  }
  return new Error(`${action}: ${error.message}`)
}

// В ilike «%» и «_» — шаблоны, «\» — экранирование. PostgREST дополнительно
// превращает «*» в «%», поэтому «*» заменяем на «_» и уточняем регулярным выражением.
function likePattern(query: string) {
  return `%${query.replace(/[\\%_]/g, '\\$&').replaceAll('*', '_')}%`
}

function regexLiteral(query: string) {
  return query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function loadTransactions(filters: TransactionFilters, signal: AbortSignal): Promise<Transaction[]> {
  let request = getSupabase().from('transactions').select(columns)
  const query = filters.query.trim().slice(0, maxQueryLength)
  if (query) {
    request = request.ilike('title', likePattern(query))
    if (query.includes('*')) request = request.filter('title', 'imatch', regexLiteral(query))
  }
  if (filters.type !== 'all') request = request.eq('type', filters.type)
  if (filters.categoryId !== 'all') request = request.eq('category_id', filters.categoryId)

  const { data, error } = await request.order('created_at', { ascending: false }).order('id')
    .abortSignal(signal).overrideTypes<TransactionRow[], { merge: false }>()
  signal.throwIfAborted()
  if (error) throw new Error(error.message)
  return data.map(fromRow)
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// null — записи нет (или id не похож на UUID); ошибка сети — исключение.
export async function loadTransaction(id: string, signal: AbortSignal): Promise<Transaction | null> {
  if (!uuid.test(id)) return null
  const { data, error } = await getSupabase().from('transactions').select(columns).eq('id', id)
    .abortSignal(signal).maybeSingle<TransactionRow>()
  signal.throwIfAborted()
  if (error) throw new Error(error.message)
  return data ? fromRow(data) : null
}

// Создание идёт React → Node → Supabase (ЛР 9): сервер проверяет токен и поля, владельца назначает сам.
// Чтение, изменение и удаление по-прежнему обращаются к Supabase напрямую под RLS.
export async function createTransaction(draft: TransactionDraft, accessToken: string, signal: AbortSignal): Promise<Transaction> {
  const row = await apiFetch<unknown>('/api/transactions', accessToken, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      title: draft.title.trim(), description: draft.description.trim(), amount: draft.amount,
      type: draft.type, category: draft.category, date: draft.date, paymentMethod: draft.paymentMethod,
    }),
  })
  if (!isTransactionRow(row)) throw new Error('API вернул операцию в неожиданном формате.')
  return fromRow(row)
}

export async function updateTransaction(id: string, draft: TransactionDraft): Promise<void> {
  const { data, error } = await getSupabase().from('transactions')
    .update(toWrite(draft)).eq('id', id).select('id').maybeSingle()
  if (error) throw writeError('Не удалось изменить операцию', error)
  if (!data) throw new Error('Операция недоступна.')
}

export async function deleteTransaction(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('transactions')
    .delete().eq('id', id).select('id').maybeSingle()
  if (error) throw new Error(`Не удалось удалить операцию: ${error.message}`)
  if (!data) throw new Error('Операция недоступна.')
}
