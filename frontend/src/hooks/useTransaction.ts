import { useEffect, useState } from 'react'
import { loadTransaction } from '../services/transactions'
import type { Transaction } from '../types/transaction'

export type TransactionState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'ready'; transaction: Transaction }

// Карточка и редактирование читают запись по id и не зависят от фильтров списка.
export function useTransaction(id: string) {
  const [state, setState] = useState<TransactionState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadTransaction(id, signal).then(transaction => {
      if (!signal.aborted) setState(transaction ? { status: 'ready', transaction } : { status: 'missing' })
    }, (error: unknown) => {
      if (!signal.aborted) setState({ status: 'error', message: error instanceof Error ? error.message : 'Ошибка сети.' })
    })
    return () => controller.abort()
  }, [id, attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt(previous => previous + 1)
  }

  return { state, retry }
}
