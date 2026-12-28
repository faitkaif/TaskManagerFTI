import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateTransactionSummary } from './summary.js'
import { parseSummaryRange } from './summary-range.js'
import { parseCreateTransaction } from './transaction-input.js'
import { HttpError, isCalendarDate } from './validation.js'

const september = { from: '2026-09-01', to: '2026-09-30' }

test('пустой набор даёт нули', () => {
  assert.deepEqual(calculateTransactionSummary([], september), { count: 0, income: 0, expense: 0, balance: 0 })
})

test('первый и последний день периода входят в сводку', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 1000, date: '2026-09-01' },
    { type: 'expense', amount: 300, date: '2026-09-30' },
  ], september)
  assert.deepEqual(result, { count: 2, income: 1000, expense: 300, balance: 700 })
})

test('даты вне периода и тот же месяц другого года не учитываются', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 500, date: '2026-08-31' },
    { type: 'expense', amount: 70, date: '2026-10-01' },
    { type: 'income', amount: 900, date: '2025-09-15' },
    { type: 'expense', amount: 40, date: '2026-09-15' },
  ], september)
  assert.deepEqual(result, { count: 1, income: 0, expense: 40, balance: -40 })
})

test('период через границу года и из одного дня', () => {
  const items = [
    { type: 'income' as const, amount: 10, date: '2026-12-31' },
    { type: 'expense' as const, amount: 4, date: '2027-01-01' },
  ]
  assert.deepEqual(calculateTransactionSummary(items, { from: '2026-12-31', to: '2027-01-01' }),
    { count: 2, income: 10, expense: 4, balance: 6 })
  assert.deepEqual(calculateTransactionSummary(items, { from: '2027-01-01', to: '2027-01-01' }),
    { count: 1, income: 0, expense: 4, balance: -4 })
})

test('копейки складываются без хвостов плавающей точки', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 0.1, date: '2026-09-05' },
    { type: 'income', amount: 0.2, date: '2026-09-06' },
    { type: 'expense', amount: 0.07, date: '2026-09-07' },
  ], september)
  assert.deepEqual(result, { count: 3, income: 0.3, expense: 0.07, balance: 0.23 })
})

test('календарная дата проверяется по-настоящему', () => {
  assert.equal(isCalendarDate('2026-02-28'), true)
  assert.equal(isCalendarDate('2028-02-29'), true)
  assert.equal(isCalendarDate('2026-02-30'), false)
  assert.equal(isCalendarDate('2026-13-01'), false)
  assert.equal(isCalendarDate('2026-9-01'), false)
})

test('период: 366 дней можно, 367 нельзя', () => {
  assert.deepEqual(parseSummaryRange({ from: '2024-01-01', to: '2024-12-31' }), { from: '2024-01-01', to: '2024-12-31' })
  assert.throws(() => parseSummaryRange({ from: '2025-01-01', to: '2026-01-02' }),
    (error: unknown) => error instanceof HttpError && error.fields?.to === 'Период не длиннее 366 дней')
})

test('парсер создания возвращает только известные нормализованные поля', () => {
  const input = parseCreateTransaction({
    title: ' Такси ', description: '', amount: 5, type: 'expense', category: 'transport', date: '2026-09-01', paymentMethod: 'cash',
  })
  assert.deepEqual(input, {
    title: 'Такси', description: '', amount: 5, type: 'expense', category: 'transport', date: '2026-09-01', paymentMethod: 'cash',
  })
})

test('поле __proto__ во входе отклоняется и не меняет прототип ошибок', () => {
  const body = JSON.parse('{"__proto__": {"polluted": true}, "title": "x"}') as unknown
  assert.throws(() => parseCreateTransaction(body), (error: unknown) =>
    error instanceof HttpError && Object.hasOwn(error.fields ?? {}, '__proto__') && !('polluted' in (error.fields ?? {})))
})
