import { useState } from 'react'
import type { FormEvent } from 'react'
import { useCategories } from '../hooks/useCategories'
import type { TransactionDraft } from '../types/transaction'

type TransactionFormProps = {
  initialValues: TransactionDraft
  onSave: (draft: TransactionDraft) => void
  onCancel: () => void
}

// В поле ввода сумма — строка: пользователь должен иметь возможность её стереть.
type FormDraft = Omit<TransactionDraft, 'amount'> & { amount: string }

export function TransactionForm({ initialValues, onSave, onCancel }: TransactionFormProps) {
  const [draft, setDraft] = useState<FormDraft>(() => ({
    ...initialValues,
    amount: initialValues.amount === 0 ? '' : String(initialValues.amount),
  }))
  const [error, setError] = useState('')

  const { state, retry } = useCategories()
  const categories = state.status === 'success' ? state.categories : []
  const canSave = categories.some(category => category.id === draft.category)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = draft.title.trim()

    if (title.length < 3 || title.length > 100) {
      setError('Название должно содержать от 3 до 100 символов.')
      return
    }
    if (!draft.date) {
      setError('Укажите дату операции.')
      return
    }
    if (!canSave) {
      setError('Укажите категорию операции.')
      return
    }
    if (draft.amount.trim() === '') {
      setError('Укажите сумму операции.')
      return
    }
    const amount = Number(draft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Сумма должна быть конечным числом больше нуля.')
      return
    }

    setError('')
    onSave({ ...draft, title, description: draft.description.trim(), amount })
  }

  return (
    <form className="transaction-form" onSubmit={handleSubmit} noValidate>
      <p className="form-hint">Поля со звёздочкой обязательны.</p>
      <label htmlFor="transaction-title">Название *</label>
      <input id="transaction-title" value={draft.title} required
        onChange={(event) => setDraft({ ...draft, title: event.target.value })} />

      <label htmlFor="transaction-description">Описание</label>
      <textarea id="transaction-description" rows={3} value={draft.description}
        onChange={(event) => setDraft({ ...draft, description: event.target.value })} />

      <label htmlFor="transaction-amount">Сумма, ₽ *</label>
      <input id="transaction-amount" type="number" step="any" required value={draft.amount}
        onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />

      <label htmlFor="transaction-type">Тип операции *</label>
      <select id="transaction-type" value={draft.type} required onChange={(event) => {
        const type = event.target.value
        if (type === 'expense' || type === 'income') setDraft({ ...draft, type })
      }}>
        <option value="expense">Расход</option>
        <option value="income">Доход</option>
      </select>

      <label htmlFor="transaction-category">Категория *</label>
      <select id="transaction-category" value={canSave ? draft.category : ''} required
        disabled={categories.length === 0}
        onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
        <option value="">Выберите категорию</option>
        {categories.map(category => (
          <option key={category.id} value={category.id}>{category.name}</option>
        ))}
      </select>
      {state.status === 'loading' && <p role="status">Загружаем категории…</p>}
      {state.status === 'error' && <p role="alert">Не удалось загрузить категории. {state.message}</p>}
      {state.status === 'success' && categories.length === 0 && <p role="status">Справочник категорий пуст.</p>}
      {state.status === 'success' && draft.category && !canSave && (
        <p role="status">Сохранённая категория «{draft.category}» недоступна. Выберите категорию из справочника.</p>
      )}
      {state.status !== 'loading' && (
        <button className="btn-secondary" type="button" onClick={retry}>
          {state.status === 'error' ? 'Повторить' : 'Обновить справочник'}
        </button>
      )}

      <label htmlFor="transaction-date">Дата *</label>
      <input id="transaction-date" type="date" value={draft.date} required
        onChange={(event) => setDraft({ ...draft, date: event.target.value })} />

      <label htmlFor="transaction-payment">Способ оплаты *</label>
      <select id="transaction-payment" value={draft.paymentMethod} required onChange={(event) => {
        const paymentMethod = event.target.value
        if (paymentMethod === 'card' || paymentMethod === 'cash' || paymentMethod === 'transfer') {
          setDraft({ ...draft, paymentMethod })
        }
      }}>
        <option value="card">Банковская карта</option>
        <option value="cash">Наличные</option>
        <option value="transfer">Банковский перевод</option>
      </select>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="btn-primary" type="submit" disabled={!canSave}>Сохранить</button>
        <button className="btn-secondary" type="button" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  )
}
