import { useState } from 'react'

type SavedRecoveryProps = {
  error: string
  onRetry: () => Promise<void>
}

export function SavedRecovery({ error, onRetry }: SavedRecoveryProps) {
  const [pending, setPending] = useState(false)
  return (
    <div className="card" role="alert">
      <p>Операция сохранена, но не удалось загрузить результат. {error}</p>
      <button type="button" className="btn-secondary" disabled={pending} onClick={async () => {
        setPending(true)
        await onRetry()
        setPending(false)
      }}>{pending ? 'Загружаем…' : 'Повторить загрузку'}</button>
    </div>
  )
}
