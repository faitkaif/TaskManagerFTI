// Чистый расчёт: не знает об Express и Supabase, период получает аргументом.
export type SummaryTransaction = {
  type: 'expense' | 'income'
  amount: number
  // Календарная дата YYYY-MM-DD.
  date: string
}

// Границы включительные, формат YYYY-MM-DD.
export type DateRange = {
  from: string
  to: string
}

export type TransactionSummary = {
  count: number
  income: number
  expense: number
  balance: number
}

// Сводка за период: from и to входят. Строки YYYY-MM-DD сравниваются как текст в календарном порядке.
// Суммы считаются в копейках, чтобы не получить 0.30000000000000004.
export function calculateTransactionSummary(items: SummaryTransaction[], range: DateRange): TransactionSummary {
  let count = 0
  let income = 0
  let expense = 0
  for (const item of items) {
    if (item.date < range.from || item.date > range.to) continue
    count += 1
    const cents = Math.round(item.amount * 100)
    if (item.type === 'income') income += cents
    else expense += cents
  }
  return { count, income: income / 100, expense: expense / 100, balance: (income - expense) / 100 }
}
