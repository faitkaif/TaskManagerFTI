import { useEffect, useState } from 'react'
import { loadCategories } from '../services/categories'
import type { Category } from '../types/category'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; categories: Category[] }

export function useCategories() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadCategories(signal).then(categories => {
      if (!signal.aborted) setState({ status: 'success', categories })
    }).catch((error: unknown) => {
      if (!signal.aborted) {
        setState({ status: 'error', message: error instanceof Error ? error.message : 'Ошибка сети.' })
      }
    })
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt(previous => previous + 1)
  }

  return { state, retry }
}
