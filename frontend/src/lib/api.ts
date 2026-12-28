export type FieldErrors = Record<string, string>

// Ответ собственного API с кодом ошибки: status нужен экрану (401 — войти снова, 400 — поля).
export class ApiError extends Error {
  status: number
  fields?: FieldErrors

  constructor(status: number, message: string, fields?: FieldErrors) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

function readError(payload: unknown): { message?: string; fields?: FieldErrors } {
  if (!payload || typeof payload !== 'object' || !('error' in payload)) return {}
  const { error } = payload
  if (!error || typeof error !== 'object') return {}
  const message = 'message' in error && typeof error.message === 'string' ? error.message : undefined
  const raw = 'fields' in error ? error.fields : undefined
  const fields = raw && typeof raw === 'object' && Object.values(raw).every(value => typeof value === 'string')
    ? raw as FieldErrors : undefined
  return { message, fields }
}

// Запрос к Node API от имени текущего пользователя. accessToken передаёт вызывающий код
// из актуальной Session (useAuth обновляет её при refresh); здесь токен не хранится и не журналируется.
export async function apiFetch<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
  if (!apiBaseUrl) {
    throw new Error('API не настроен: укажите VITE_API_BASE_URL в frontend/.env.local и перезапустите Vite.')
  }

  const headers = new Headers(init.headers)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  headers.set('Authorization', `Bearer ${accessToken}`)

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers })
  } catch (error) {
    init.signal?.throwIfAborted()
    // fetch падает без ответа: процесс остановлен, неверный адрес или CORS.
    throw new Error('Backend недоступен. Проверьте, что API запущен, и повторите. Список и редактирование работают напрямую с Supabase.',
      { cause: error })
  }

  const payload: unknown = await response.json().catch(() => null)
  init.signal?.throwIfAborted()
  if (response.status === 401) throw new ApiError(401, 'Сессия истекла. Войдите снова.')
  if (!response.ok) {
    const { message = 'неизвестная ошибка', fields } = readError(payload)
    throw new ApiError(response.status, response.status >= 500 ? `Ошибка API (${response.status}): ${message}` : message, fields)
  }
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new Error('API вернул ответ в неожиданном формате.')
  }
  return payload.data as T
}
