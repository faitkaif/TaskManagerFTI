import type { Category } from '../types/category'

function isCategory(value: unknown): value is Category {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    value.id.length > 0 && value.id === value.id.trim() &&
    'name' in value && typeof value.name === 'string' && value.name.trim().length > 0
}

export async function loadCategories(signal: AbortSignal): Promise<Category[]> {
  const response = await fetch(import.meta.env.BASE_URL + 'demo/categories.json', { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`Ошибка загрузки категорий (HTTP ${response.status}).`)

  const data: unknown = await response.json()
  if (!Array.isArray(data) || !data.every(isCategory)) {
    throw new Error('Неверная структура справочника категорий.')
  }
  if (new Set(data.map(category => category.id)).size !== data.length) {
    throw new Error('В справочнике повторяются идентификаторы категорий.')
  }
  return data
}
