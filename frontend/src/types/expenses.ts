export const categories = ['Transport', 'Stay', 'Food', 'Activities', 'Other'] as const
export type Category = typeof categories[number]

export interface Expense {
  label: string
  category: Category
  amount_paise: number
  payer: string
  participants: string[]
  split_type: 'equal' | 'percentage' | 'exact'
  shares: number[] | null
}

export interface ExpensePlan {
  revision: number
  budget_paise: number | null
  expenses: Expense[]
}

export interface Transfer {
  sender: string
  recipient: string
  amount_paise: number
}

export interface Repayment extends Transfer {
  id: string
  recorded_at: string
}

export type ExpenseUpdate = ExpensePlan | { revision: number; record: Transfer } | { revision: number; undo: string }

export interface ExpenseSummary extends ExpensePlan {
  suggestions: Transfer[]
  repayments: Repayment[]
  spent_paise: number
  category_paise: Partial<Record<Category, number>>
  balances_paise: Record<string, number>
}
