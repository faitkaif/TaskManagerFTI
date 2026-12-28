export type TransactionType = 'expense' | 'income'
export type PaymentMethod = 'card' | 'cash' | 'transfer'

export type Transaction = {
  id: string
  title: string
  description: string
  amount: number
  type: TransactionType
  // id категории из справочника; categoryName приходит из вложенного select.
  category: string
  categoryName: string
  date: string
  paymentMethod: PaymentMethod
}

// id, владелец и название категории назначаются базой, а не формой.
export type TransactionDraft = Omit<Transaction, 'id' | 'categoryName'>

// Значения полей формы: сумма — строка, пользователь должен иметь возможность её стереть.
export type TransactionFormValues = Omit<TransactionDraft, 'amount'> & { amount: string }
