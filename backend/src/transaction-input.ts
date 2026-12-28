import { HttpError, isCalendarDate, throwIfFieldErrors } from './validation.js'

// Вход POST /api/transactions. owner_id, id и created_at назначает сервер и база, во входе их нет.
export type CreateTransactionInput = {
  title: string
  description: string
  amount: number
  type: 'expense' | 'income'
  category: string
  date: string
  paymentMethod: 'card' | 'cash' | 'transfer'
}

const allowedFields = new Set(['title', 'description', 'amount', 'type', 'category', 'date', 'paymentMethod'])

// Длина в символах Unicode, как char_length в PostgreSQL (эмодзи — один символ).
const length = (text: string) => [...text].length

// TypeScript не проверяет JSON из сети: каждое поле проверяется во время выполнения,
// все ошибки собираются сразу, в результат копируются только известные поля.
export function parseCreateTransaction(value: unknown): CreateTransactionInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Ожидается JSON-объект')
  }
  const body = value as Record<string, unknown>
  // JSON не умеет undefined: undefined здесь означает «поля нет».
  const field = (name: string) => Object.hasOwn(body, name) ? body[name] : undefined
  const errors = new Map<string, string>()

  for (const name of Object.keys(body)) {
    if (!allowedFields.has(name)) errors.set(name, 'Поле не поддерживается')
  }

  const rawTitle = field('title')
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : ''
  if (length(title) < 3 || length(title) > 100) errors.set('title', 'Название — строка от 3 до 100 символов')

  // Описание необязательно: отсутствующее поле — пустая строка, но null или число — ошибка.
  const rawDescription = Object.hasOwn(body, 'description') ? body.description : ''
  const description = typeof rawDescription === 'string' ? rawDescription.trim() : ''
  if (typeof rawDescription !== 'string' || length(description) > 2000) {
    errors.set('description', 'Описание — строка до 2000 символов')
  }

  const amount = field('amount')
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    errors.set('amount', 'Сумма — число больше 0')
  }

  const type = field('type')
  if (type !== 'expense' && type !== 'income') errors.set('type', 'Тип — expense или income')

  const category = field('category')
  if (typeof category !== 'string' || category.trim() === '') errors.set('category', 'Укажите категорию')

  const date = field('date')
  if (!isCalendarDate(date)) errors.set('date', 'Дата — существующий день в формате YYYY-MM-DD')

  const paymentMethod = field('paymentMethod')
  if (paymentMethod !== 'card' && paymentMethod !== 'cash' && paymentMethod !== 'transfer') {
    errors.set('paymentMethod', 'Способ оплаты — card, cash или transfer')
  }

  throwIfFieldErrors(errors, 'Проверьте поля операции')
  return {
    title,
    description,
    amount: amount as number,
    type: type as CreateTransactionInput['type'],
    category: category as string,
    date: date as string,
    paymentMethod: paymentMethod as CreateTransactionInput['paymentMethod'],
  }
}
