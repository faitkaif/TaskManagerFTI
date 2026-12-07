import { useLayoutEffect, useRef, useState } from 'react'

export function useTransactionMutation() {
  const active = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  // Запрос уже отправлен; при уходе игнорируем его результат в этой форме/карточке.
  useLayoutEffect(() => () => active.current?.abort(), [])

  async function run(operation: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setPending(true)
    setError('')
    try {
      await operation(controller.signal)
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error && cause.message ? `${failure} ${cause.message}` : failure)
      }
    } finally {
      active.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return { pending, error, setError, run }
}
