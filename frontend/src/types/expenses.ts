export const categories = ['Transport', 'Stay', 'Food', 'Activities', 'Other'] as const
export type Category = typeof categories[number]

export interface Expense {
  label: string
  category: Category
  amount_paise: number
  payer: string
  participants: string[]
}

export interface ExpensePlan {
  revision: number
  budget_paise: number | null
  expenses: Expense[]
}

export interface ExpenseSummary extends ExpensePlan {
  spent_paise: number
  category_paise: Partial<Record<Category, number>>
  balances_paise: Record<string, number>
}
