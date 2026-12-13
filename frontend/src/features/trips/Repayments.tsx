import { useState, type SubmitEvent } from 'react'

import type { ExpenseSummary, ExpenseUpdate, Repayment, Transfer } from '@/types/expenses'
import { btnNav, textLink, tripInput } from '@/utils/ui'

import { hundredths, money } from './expenseAmounts'

export type PaymentAction = { record: Transfer } | { undo: Repayment }

export function Repayments({ data, onSelect }: {
  data: ExpenseSummary
  onSelect?: (action: PaymentAction) => void
}) {
  if (!data.expenses.length && !data.repayments.length) return null
  return (
    <section className="grid min-w-0 gap-2 border-t border-rule pt-3" aria-label="Repayments">
      <h3 className="text-lg">{data.suggestions.length ? 'Suggested repayments' : 'All settled'}</h3>
      {data.suggestions.length > 0 && (
        <>
          <p className="text-sm text-muted">Record money already paid outside TripPilot. Repayments leave trip spending unchanged.</p>
          <ul className="grid max-h-56 gap-2 overflow-y-auto">
            {data.suggestions.map(payment => (
              <li key={JSON.stringify([payment.sender, payment.recipient])}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand/60 px-3 py-2">
                <span className="wrap-anywhere">{payment.sender} pays {payment.recipient} <strong>{money(payment.amount_paise)}</strong></span>
                {onSelect && data.repayments.length < 500 && (
                  <button className={textLink} onClick={() => onSelect({ record: payment })}>Record repayment</button>
                )}
              </li>
            ))}
          </ul>
          {data.repayments.length >= 500 && <p role="status">This trip has reached 500 repayments.</p>}
        </>
      )}
      {data.repayments.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 font-semibold">Repayment history ({data.repayments.length})</summary>
          <ul className="max-h-56 divide-y divide-rule overflow-y-auto">
            {data.repayments.map(payment => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="wrap-anywhere">
                  {payment.sender} paid {payment.recipient} {money(payment.amount_paise)}
                  <time className="block text-muted" dateTime={payment.recorded_at}>
                    Recorded {new Date(payment.recorded_at).toLocaleString('en-IN')}
                  </time>
                </div>
                {onSelect && <button className={textLink} onClick={() => onSelect({ undo: payment })}>Undo</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

export function RepaymentForm({ action, revision, busy, cancel, commit }: {
  action: PaymentAction; revision: number; busy: boolean; cancel: () => void
  commit: (update: ExpenseUpdate) => Promise<void>
}) {
  const undo = 'undo' in action
  const payment = undo ? action.undo : action.record
  const [error, setError] = useState('')

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if ('undo' in action) {
      void commit({ revision, undo: action.undo.id })
      return
    }
    const amount = hundredths(String(new FormData(event.currentTarget).get('amount')))
    if (!(amount > 0 && amount <= payment.amount_paise)) {
      setError(`Enter an amount between ₹0.01 and ${money(payment.amount_paise)}.`)
      return
    }
    void commit({ revision, record: { ...action.record, amount_paise: amount } })
  }

  return (
    <form onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-3 rounded-xl border border-rule p-4" disabled={busy}>
        <strong className="wrap-anywhere">{undo ? 'Undo repayment' : 'Record repayment'} · {payment.sender} to {payment.recipient} · {money(payment.amount_paise)}</strong>
        {undo ? <p>This removes the record and recalculates balances.</p> : (
          <label className="grid gap-1">Amount repaid (₹)
            <input className={tripInput} name="amount" inputMode="decimal" required defaultValue={(payment.amount_paise / 100).toFixed(2)} />
            <span className="text-sm text-muted">Enter the full or partial amount already paid. No money will be transferred.</span>
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button className={btnNav}>{undo ? 'Confirm undo' : 'Confirm repayment'}</button>
          <button className={textLink} type="button" onClick={cancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  )
}
