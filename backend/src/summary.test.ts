import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateTransactionSummary, localDate } from './summary.js'
import { isCalendarDate, parseSummaryBody } from './validation.js'

const today = '2026-09-22'

test('пустой набор даёт нули', () => {
  assert.deepEqual(calculateTransactionSummary([], today), { income: 0, expense: 0, balance: 0 })
})

test('первый и последний день месяца входят в сводку', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 1000, date: '2026-09-01' },
    { type: 'expense', amount: 300, date: '2026-09-30' },
  ], today)
  assert.deepEqual(result, { income: 1000, expense: 300, balance: 700 })
})

test('соседние месяцы и тот же месяц другого года не учитываются', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 500, date: '2026-08-31' },
    { type: 'expense', amount: 70, date: '2026-10-01' },
    { type: 'income', amount: 900, date: '2025-09-15' },
    { type: 'expense', amount: 40, date: '2026-09-15' },
  ], today)
  assert.deepEqual(result, { income: 0, expense: 40, balance: -40 })
})

test('расходы больше доходов — отрицательный баланс', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 100, date: '2026-09-02' },
    { type: 'expense', amount: 250.5, date: '2026-09-03' },
  ], today)
  assert.deepEqual(result, { income: 100, expense: 250.5, balance: -150.5 })
})

test('копейки складываются без хвостов плавающей точки', () => {
  const result = calculateTransactionSummary([
    { type: 'income', amount: 0.1, date: '2026-09-05' },
    { type: 'income', amount: 0.2, date: '2026-09-06' },
    { type: 'expense', amount: 0.07, date: '2026-09-07' },
  ], today)
  assert.deepEqual(result, { income: 0.3, expense: 0.07, balance: 0.23 })
})

test('опорная дата берётся по локальному времени, а не UTC', () => {
  // Локальная полночь 1 октября: в любом часовом поясе это 2026-10-01.
  assert.equal(localDate(new Date(2026, 9, 1, 0, 30)), '2026-10-01')
})

test('календарная дата проверяется по-настоящему', () => {
  assert.equal(isCalendarDate('2026-02-28'), true)
  assert.equal(isCalendarDate('2028-02-29'), true)
  assert.equal(isCalendarDate('2026-02-30'), false)
  assert.equal(isCalendarDate('2026-13-01'), false)
  assert.equal(isCalendarDate('2026-9-01'), false)
})

test('парсер оставляет только нужные поля', () => {
  const items = parseSummaryBody({ items: [{ type: 'income', amount: 5, date: '2026-09-01', title: 'x' }] })
  assert.deepEqual(items, [{ type: 'income', amount: 5, date: '2026-09-01' }])
})
