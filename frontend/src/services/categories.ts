import { getSupabase } from '../lib/supabase'
import type { Category } from '../types/category'

function isCategory(value: unknown): value is Category {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    value.id.length > 0 && value.id === value.id.trim() &&
    'name' in value && typeof value.name === 'string' && value.name.trim().length > 0
}

export async function loadCategories(signal: AbortSignal): Promise<Category[]> {
  const { data, error } = await getSupabase()
    .from('categories')
    .select('id, name')
    .order('name')
    .abortSignal(signal)
  signal.throwIfAborted()
  if (error) throw new Error(error.message)

  if (!Array.isArray(data) || !data.every(isCategory)) {
    throw new Error('Неверная структура справочника категорий.')
  }
  if (new Set(data.map(category => category.id)).size !== data.length) {
    throw new Error('В справочнике повторяются идентификаторы категорий.')
  }
  return data
}
