import { Link } from 'react-router'
import type { TransactionState } from '../hooks/useTransaction'

type Props = {
  id: string
  state: Exclude<TransactionState, { status: 'ready' }>
  onRetry: () => void
}

// Загрузка, ошибка сети и «не найдено» — разные состояния.
export function TransactionLoadState({ id, state, onRetry }: Props) {
  if (state.status === 'loading') return <p role="status">Загружаем операцию…</p>
  if (state.status === 'error') return (
    <section className="card">
      <p role="alert">Не удалось загрузить операцию. {state.message}</p>
      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onRetry}>Повторить загрузку</button>
        <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
      </div>
    </section>
  )
  return (
    <section className="card transaction-not-found">
      <h1>Операция не найдена</h1>
      <p>Запись с идентификатором <code>{id}</code> отсутствует, удалена или принадлежит другому аккаунту.</p>
      <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
    </section>
  )
}
