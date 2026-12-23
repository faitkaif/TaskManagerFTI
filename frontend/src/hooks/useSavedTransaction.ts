import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { loadTransaction } from '../services/transactions'

// После успешной записи перечитываем её тем же select и только потом переходим.
// Если чтение не удалось, повторяем только чтение — запись уже в базе.
export function useSavedTransaction() {
  const navigate = useNavigate()
  const active = useRef<AbortController | null>(null)
  const [saved, setSaved] = useState<{ id: string; error: string } | null>(null)

  useLayoutEffect(() => () => active.current?.abort(), [])

  async function confirm(id: string) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    try {
      const transaction = await loadTransaction(id, controller.signal)
      if (!transaction) throw new Error('Запись не найдена после сохранения.')
      navigate(`/transactions/${id}`)
    } catch (error) {
      if (!controller.signal.aborted) {
        setSaved({ id, error: error instanceof Error ? error.message : 'Ошибка сети.' })
      }
    }
  }

  return { saved, confirm }
}
