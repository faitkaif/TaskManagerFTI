// Чистый расчёт: не знает об Express, дату «сегодня» получает аргументом.
export type SummaryTransaction = {
  type: 'expense' | 'income'
  amount: number
  // Календарная дата YYYY-MM-DD.
  date: string
}

export type TransactionSummary = {
  income: number
  expense: number
  balance: number
}

// Сводка за календарный месяц даты today (первый и последний день включены).
// Суммы считаются в копейках, чтобы не получить 0.30000000000000004.
export function calculateTransactionSummary(items: SummaryTransaction[], today: string): TransactionSummary {
  const month = today.slice(0, 7)
  let income = 0
  let expense = 0
  for (const item of items) {
    if (item.date.slice(0, 7) !== month) continue
    const cents = Math.round(item.amount * 100)
    if (item.type === 'income') income += cents
    else expense += cents
  }
  return { income: income / 100, expense: expense / 100, balance: (income - expense) / 100 }
}

// Локальная дата процесса в формате YYYY-MM-DD. toISOString дал бы дату в UTC:
// ночью 1-го числа в UTC+2 это ещё прошлый месяц.
export function localDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}
