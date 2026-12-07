import { getSupabase } from '../lib/supabase'
import type { Transaction, TransactionDraft } from '../types/transaction'

const columns = 'id, title, description, amount, type, category_id, date, payment_method'

type TransactionRow = Omit<Transaction, 'category' | 'paymentMethod'> & {
  category_id: string
  payment_method: Transaction['paymentMethod']
}

function toWrite(draft: TransactionDraft) {
  return {
    title: draft.title.trim(), description: draft.description.trim(), amount: draft.amount,
    type: draft.type, date: draft.date, category_id: draft.category, payment_method: draft.paymentMethod,
  }
}

export async function loadTransactions(signal: AbortSignal): Promise<Transaction[]> {
  const { data, error } = await getSupabase().from('transactions').select(columns)
    .order('created_at', { ascending: false }).order('id').abortSignal(signal)
    .overrideTypes<TransactionRow[], { merge: false }>()
  signal.throwIfAborted()
  if (error) throw new Error(error.message)
  return data.map(({ category_id, payment_method, ...fields }) => ({
    ...fields, category: category_id, paymentMethod: payment_method,
  }))
}

export async function createTransaction(draft: TransactionDraft): Promise<string> {
  const { data, error } = await getSupabase().from('transactions')
    .insert(toWrite(draft)).select('id').single<{ id: string }>()
  if (error) throw new Error(`Не удалось создать операцию: ${error.message}`)
  return data.id
}

export async function updateTransaction(id: string, draft: TransactionDraft): Promise<void> {
  const { data, error } = await getSupabase().from('transactions')
    .update(toWrite(draft)).eq('id', id).select('id').maybeSingle()
  if (error) throw new Error(`Не удалось изменить операцию: ${error.message}`)
  if (!data) throw new Error('Операция недоступна.')
}

export async function deleteTransaction(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('transactions')
    .delete().eq('id', id).select('id').maybeSingle()
  if (error) throw new Error(`Не удалось удалить операцию: ${error.message}`)
  if (!data) throw new Error('Операция недоступна.')
}
