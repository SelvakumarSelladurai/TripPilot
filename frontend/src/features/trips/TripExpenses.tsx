import { ChevronDown, Wallet } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'

import { useAppDispatch } from '@/hooks/store'
import { categories, type Category, type Expense, type ExpensePlan, type ExpenseSummary, type ExpenseUpdate } from '@/types/expenses'
import type { JourneyTotals } from '@/types/transport'
import { btnNav, textLink, tripInput, tripPanel } from '@/utils/ui'

import { currency, hundredths, money } from './expenseAmounts'
import { Repayments, RepaymentForm, type PaymentAction } from './Repayments'
import { tripsApi } from './tripsApi'

const field = 'grid min-w-0 gap-1 text-sm font-semibold'
const input = tripInput + ' w-full'

type Props = { id: string; username: string; canEdit: boolean; estimate?: JourneyTotals }
type Action = 'budget' | 'new' | { index: number; remove: boolean }

export function TripExpenses(props: Props) {
  const [opened, setOpened] = useState(false)
  return (
    <details className={`${tripPanel} group mt-6 block`} onToggle={event => setOpened(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2">
        <Wallet size={20} className="text-brand-700" aria-hidden />
        <h2 className="text-2xl">Budget &amp; expenses</h2>
        <ChevronDown className="ml-auto group-open:rotate-180" size={18} aria-hidden />
      </summary>
      <p className="text-sm text-muted">Online only. The owner can share a summary with traveler names and balances.</p>
      {opened && <ExpenseLedger {...props} />}
    </details>
  )
}

function ExpenseLedger({ id, username, canEdit, estimate }: Props) {
  const key = { id, username }
  const dispatch = useAppDispatch()
  const query = tripsApi.useGetExpensesQuery(key, { refetchOnMountOrArgChange: true })
  const [save, mutation] = tripsApi.useSaveExpensesMutation()
  const [action, setAction] = useState<Action | PaymentAction | null>(null)
  const data = query.currentData
  const status = mutation.error && 'status' in mutation.error ? mutation.error.status : null

  if (query.isError || status === 403 || status === 401 || status === 404) {
    return <p role="alert">Expenses unavailable. Check your connection and trip access.{' '}
      <button className={textLink} onClick={() => {
        mutation.reset()
        setAction(null)
        void query.refetch()
      }}>Retry</button>
    </p>
  }
  if (!data || query.isFetching) return <p role="status">Loading expenses…</p>

  function close() {
    mutation.reset()
    setAction(null)
  }

  async function commit(plan: ExpenseUpdate) {
    const result = await save({ ...key, plan })
    if (result.data) {
      dispatch(tripsApi.util.updateQueryData('getExpenses', key, () => result.data))
      close()
    }
  }

  return (
    <div className="mt-4 grid min-w-0 gap-4">
      <Summary data={data} estimate={estimate} />
      <Repayments data={data} onSelect={canEdit && !action ? setAction : undefined} />
      {canEdit && !action && (
        <div className="flex flex-wrap gap-3">
          <button className={btnNav} onClick={() => setAction('budget')}>
            {data.budget_paise === null ? 'Set budget' : 'Edit budget'}
          </button>
          <button className={btnNav} disabled={data.expenses.length >= 200} onClick={() => setAction('new')}>
            Add expense
          </button>
          <button className={textLink} onClick={() => void query.refetch()}>Refresh expenses</button>
        </div>
      )}
      {status === 409 ? (
        <p role="alert">Someone updated these expenses. Reload to discard this draft and see their changes.{' '}
          <button className={textLink} onClick={() => { close(); void query.refetch() }}>Reload expenses</button>
        </p>
      ) : action && typeof action === 'object' && !('index' in action) ? (
        <RepaymentForm action={action} revision={data.revision} busy={mutation.isLoading} cancel={close} commit={commit} />
      ) : action && (
        <ExpenseForm action={action} data={data} username={username} cancel={close}
          busy={mutation.isLoading} commit={commit} />
      )}
      {mutation.isError && status !== 409 && (
        <p role="alert">{status === 422 ? 'Check the amounts and traveler names.' : 'Could not save. Check your connection and try again.'}</p>
      )}
      {!data.expenses.length && <p className="text-sm text-muted">No expenses recorded yet.</p>}
      <ul className="max-h-96 divide-y divide-rule overflow-y-auto">
        {data.expenses.map((item, index) => (
          <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0 wrap-anywhere">
              <strong>{item.label} · {money(item.amount_paise)}</strong>
              <p className="text-sm text-muted">{item.category} · Paid by {item.payer} · {item.split_type === 'equal' ? 'Split equally' : 'Custom split'} · {item.participants.map((name, i) => {
                const value = item.shares?.[i]
                if (value == null) return name
                return name + ' ' + (item.split_type === 'exact' ? money(value) : value / 100 + '%')
              }).join(', ')}</p>
            </div>
            {canEdit && !action && (
              <div className="flex gap-3 text-sm">
                <button className={textLink} aria-label={`Edit ${item.label}`} onClick={() => setAction({ index, remove: false })}>Edit</button>
                <button className={textLink} aria-label={`Remove ${item.label}`} onClick={() => setAction({ index, remove: true })}>Remove</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Summary({ data, estimate }: { data: ExpenseSummary; estimate?: JourneyTotals }) {
  const remaining = data.budget_paise === null ? null : data.budget_paise - data.spent_paise
  return (
    <>
      <div className="rounded-xl bg-sand/60 p-4">
        <div className="flex flex-wrap justify-between gap-2 font-bold" aria-live="polite">
          <span>{money(data.spent_paise)} spent{data.budget_paise !== null && ` of ${money(data.budget_paise)}`}</span>
          {remaining !== null && <span className={remaining < 0 ? 'text-red-800' : 'text-brand-700'}>
            {money(Math.abs(remaining))} {remaining < 0 ? 'over budget' : 'left'}
          </span>}
        </div>
        {!!data.budget_paise && <progress aria-label="Budget spent" className="mt-2 h-2 w-full accent-brand-700"
          value={Math.min(data.spent_paise, data.budget_paise)} max={data.budget_paise} />}
        <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
          {Object.entries(data.category_paise).map(([name, amount]) => <span key={name}>{name} {money(amount)}</span>)}
        </div>
        {estimate?.total_cost != null && (
          <p className="mt-2 text-sm text-muted">Transport recorded {money(data.category_paise.Transport ?? 0)} ·
            Route estimate {currency.format(Number(estimate.total_cost))}{estimate.cost_partial && ' (partial)'} excluded from spending</p>
        )}
      </div>
      {Object.keys(data.balances_paise).length > 0 && (
        <div>
          <h3 className="text-lg">Group balances</h3>
          <ul className="max-h-48 overflow-y-auto text-sm">
            {Object.entries(data.balances_paise).map(([name, amount]) => (
              <li className="flex justify-between gap-2 py-1" key={name}>
                <strong className="wrap-anywhere">{name}</strong>
                <span>{amount === 0 ? 'Settled' : `${amount > 0 ? 'Gets back' : 'Owes'} ${money(Math.abs(amount))}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function ExpenseForm({ action, data, username, commit, busy, cancel }: {
  action: Action; data: ExpenseSummary; username: string; busy: boolean
  commit: (plan: ExpensePlan) => Promise<void>; cancel: () => void
}) {
  const index = typeof action === 'object' ? action.index : -1
  const item = data.expenses[index]
  const budget = action === 'budget'
  const remove = typeof action === 'object' && action.remove
  const initial = budget ? data.budget_paise : item?.amount_paise
  const [error, setError] = useState('')
  const [split, setSplit] = useState<Expense['split_type']>(item?.split_type ?? 'equal')
  const [people, setPeople] = useState(item?.participants.join(', ') ?? username)
  const participants = people.split(',').map(name => name.trim())

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const read = (name: string) => String(fields.get(name) ?? '').trim()
    const amount = read('amount')
    const paise = hundredths(amount)
    const plan = { revision: data.revision, budget_paise: data.budget_paise, expenses: [...data.expenses] }
    if (remove) plan.expenses.splice(index, 1)
    else if (budget) plan.budget_paise = amount ? paise : null
    else {
      const shares = split === 'equal' ? null : participants.map((_, i) => hundredths(read('share-' + i)))
      if (!read('label') || !read('payer') || paise <= 0) return setError('Enter a name, payer and positive amount.')
      if (participants.length > 50 || participants.some(name => !name || name.length > 40)
        || new Set(participants.map(name => name.toLowerCase())).size !== participants.length) {
        return setError('Enter up to 50 distinct names of 1–40 characters each.')
      }
      if (shares && shares.reduce((sum, share) => sum + share, 0) !== (split === 'exact' ? paise : 10000)) {
        return setError('Shares must add up to ' + (split === 'exact' ? money(paise) : '100%') + '.')
      }
      const entry: Expense = {
        split_type: split, shares,
        label: read('label'), category: read('category') as Category, amount_paise: paise,
        payer: read('payer'), participants,
      }
      if (item) plan.expenses[index] = entry
      else plan.expenses.unshift(entry)
    }
    setError('')
    void commit(plan)
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 rounded-xl border border-rule p-4">
        {remove ? <strong className="wrap-anywhere">Remove {item?.label} from expenses?</strong> : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={field}>{budget ? 'Trip budget (₹)' : 'Amount (₹)'}
              <input className={input} name="amount" inputMode="decimal" required={!budget}
                pattern="[0-9]{1,9}([.][0-9]{1,2})?" title="Up to nine digits and two decimal places"
                defaultValue={initial == null ? '' : (initial / 100).toFixed(2)} />
              {budget && <span className="font-normal text-muted">Leave blank to clear the budget.</span>}
            </label>
            {!budget && <>
              <label className={field}>Expense name
                <input className={input} required name="label" maxLength={100} defaultValue={item?.label} placeholder="Lunch in Ooty" />
              </label>
              <label className={field}>Category
                <select className={input} name="category" defaultValue={item?.category}>
                  {categories.map(name => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label className={field}>Paid by
                <input className={input} required name="payer" pattern="[^,]+" maxLength={40} defaultValue={item?.payer ?? username} />
              </label>
              <label className={field}>Split method
                <select className={input} value={split} onChange={event => setSplit(event.target.value as Expense['split_type'])}>
                  <option value="equal">Equal shares</option>
                  <option value="exact">Exact amounts</option>
                  <option value="percentage">Percentages</option>
                </select>
              </label>
              <label className={field}>{split === 'equal' ? 'Split equally among' : 'Travelers'}
                <input className={input} required name="people" value={people} onChange={event => setPeople(event.target.value)} />
                <span className="font-normal text-muted">Separate names with commas. Include the payer if they share the cost.</span>
              </label>
              {split !== 'equal' && participants.slice(0, 50).map((person, index) => {
                const original = item?.participants.indexOf(person) ?? -1
                const share = item?.split_type === split ? item.shares?.[original] : undefined
                return person && (
                  <label key={JSON.stringify([split, person, index])} className={field + ' wrap-anywhere'}>
                    {person} share ({split === 'exact' ? '₹' : '%'})
                    <input className={input} name={'share-' + index} required inputMode="decimal"
                      pattern="[0-9]{1,9}([.][0-9]{1,2})?" defaultValue={share == null ? '' : (share / 100).toFixed(2)} />
                  </label>
                )
              })}
            </>}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button className={btnNav}>{remove ? 'Confirm removal' : budget ? 'Save budget' : 'Save expense'}</button>
          <button type="button" className={textLink} onClick={cancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  )
}
