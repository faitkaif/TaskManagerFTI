import { useState, type FormEvent } from 'react'
import { emptyTransactionFilters, maxQueryLength, type TransactionFilters } from '../services/transactions'
import type { Category } from '../types/category'

type Props = {
  value: TransactionFilters
  categories: Category[]
  categoriesError: string
  pending: boolean
  onApply: (filters: TransactionFilters) => void
}

// Черновик меняется при вводе; запрос уходит только по «Применить» или «Сбросить».
export function TransactionFiltersForm({ value, categories, categoriesError, pending, onApply }: Props) {
  const [draft, setDraft] = useState(value)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onApply({ ...draft, query: draft.query.trim() })
  }

  function reset() {
    setDraft(emptyTransactionFilters)
    onApply(emptyTransactionFilters)
  }

  return (
    <form className="card filters-form" role="search" onSubmit={submit} aria-busy={pending}>
      <div className="filters-field">
        <label htmlFor="filter-query">Поиск по названию</label>
        <input id="filter-query" type="search" maxLength={maxQueryLength} value={draft.query}
          placeholder="Например, такси" onChange={event => setDraft({ ...draft, query: event.target.value })} />
      </div>
      <div className="filters-field">
        <label htmlFor="filter-type">Тип операции</label>
        <select id="filter-type" value={draft.type} onChange={event => {
          const type = event.target.value
          if (type === 'all' || type === 'expense' || type === 'income') setDraft({ ...draft, type })
        }}>
          <option value="all">Все операции</option>
          <option value="expense">Расходы</option>
          <option value="income">Доходы</option>
        </select>
      </div>
      <div className="filters-field">
        <label htmlFor="filter-category">Категория</label>
        <select id="filter-category" value={draft.categoryId}
          onChange={event => setDraft({ ...draft, categoryId: event.target.value })}>
          <option value="all">Все категории</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
        {categoriesError && <small role="alert">Категории не загружены: {categoriesError}</small>}
      </div>
      <div className="form-actions">
        <button type="submit" className="btn-primary">{pending ? 'Ищем…' : 'Применить'}</button>
        <button type="button" className="btn-secondary" onClick={reset}>Сбросить</button>
      </div>
    </form>
  )
}
