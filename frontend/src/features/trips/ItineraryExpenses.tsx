import { Wallet } from 'lucide-react'

import type { ItineraryBudget } from '@/types/trips'

import { money } from './expenseAmounts'

export function ItineraryExpenses({ data }: { data: ItineraryBudget }) {
  const remaining = data.budget_paise == null ? null : data.budget_paise - data.spent_paise
  const balances = Object.entries(data.balances_paise)
  return (
    <section aria-labelledby="budget-heading"
      className="min-w-0 rounded-panel border border-rule bg-paper p-[clamp(0.9rem,3vw,1.35rem)] print:mb-3 print:rounded-none print:border-0 print:bg-white print:px-0">
      <h2 id="budget-heading" className="flex items-center gap-2 text-[1.55rem] print:break-after-avoid print:text-[1.2rem]">
        <Wallet size={20} aria-hidden /> Budget &amp; balances
      </h2>
      <dl className="my-3 flex flex-wrap gap-x-10 gap-y-3 rounded-xl bg-sand/60 p-4 text-sm print:break-inside-avoid print:p-0 [&_dd]:text-lg [&_dd]:font-bold">
        <div><dt>Trip budget</dt><dd>{data.budget_paise == null ? 'Not set' : money(data.budget_paise)}</dd></div>
        <div><dt>Total spent</dt><dd>{money(data.spent_paise)}</dd></div>
        {remaining !== null && <div>
          <dt>{remaining < 0 ? 'Over budget' : 'Remaining'}</dt>
          <dd className={remaining < 0 ? 'text-red-800' : 'text-brand-700'}>{money(Math.abs(remaining))}</dd>
        </div>}
      </dl>
      {Object.keys(data.category_paise).length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted print:text-black">
          {Object.entries(data.category_paise).map(([name, value]) => (
            <li key={name}>{name} <strong>{money(value)}</strong></li>
          ))}
        </ul>
      )}
      {balances.length > 0 && (
        <div className="mt-4 grid gap-5 border-t border-rule pt-3 sm:grid-cols-2 print:block print:space-y-3">
          <div className="min-w-0">
            <h3 className="mb-2 text-lg print:break-after-avoid">Group balances</h3>
            <dl className="space-y-2 text-sm">
              {balances.map(([name, amount]) => (
                <div key={name} className="flex flex-wrap justify-between gap-x-3 print:break-inside-avoid">
                  <dt className="wrap-anywhere">{name}</dt>
                  <dd className="font-semibold">{amount === 0 ? 'Settled' :
                    (amount > 0 ? 'Gets back ' : 'Owes ') + money(Math.abs(amount))}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-lg print:break-after-avoid">Suggested repayments</h3>
            {!data.suggestions.length && <p className="text-sm">All settled</p>}
            <ul className="space-y-2 text-sm">
              {data.suggestions.map(({ sender, recipient, amount_paise }) => (
                <li key={JSON.stringify([sender, recipient])} className="wrap-anywhere print:break-inside-avoid">
                  {sender} pays {recipient} <strong>{money(amount_paise)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}
