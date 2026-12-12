import { CheckSquare, Plus, Trash2 } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'

import type { TripChecklistItem } from '@/types/trips'
import { btnNav, textLink, tripInput, tripPanel } from '@/utils/ui'

export function TripChecklist({
  items,
  pending,
  readOnly = false,
  onSave,
}: {
  items: TripChecklistItem[]
  pending: boolean
  readOnly?: boolean
  onSave: (items: TripChecklistItem[]) => Promise<boolean>
}) {
  const [draftLabel, setDraftLabel] = useState('')
  const [pendingUpdate, setPendingUpdate] = useState<{ from: TripChecklistItem[]; to: TripChecklistItem[] } | null>(null)
  const displayedItems = pendingUpdate && pendingUpdate.from === items ? pendingUpdate.to : items
  const doneCount = displayedItems.filter((item) => item.completed).length
  const full = displayedItems.length >= 50

  async function commitChecklist(next: TripChecklistItem[]) {
    if (readOnly) return false
    setPendingUpdate({ from: items, to: next })
    const saved = await onSave(next)
    if (!saved) setPendingUpdate(null)
    return saved
  }

  async function addItem(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || pending || full) return
    const input = event.currentTarget.elements.namedItem('checklist_item') as HTMLInputElement
    const label = draftLabel.trim()
    if (!label) {
      input.setCustomValidity('Enter a checklist item.')
      input.reportValidity()
      return
    }
    if (await onSave([...items, { label, completed: false }])) {
      setDraftLabel('')
    }
  }

  async function toggleItem(index: number) {
    if (readOnly || pending) return
    const next = displayedItems.map((item, itemIndex) => (
      itemIndex === index ? { ...item, completed: !item.completed } : item
    ))
    await commitChecklist(next)
  }

  async function removeItem(index: number) {
    if (readOnly || pending) return
    await commitChecklist(displayedItems.filter((_, itemIndex) => itemIndex !== index))
  }

  async function clearCompleted() {
    if (readOnly || pending || !doneCount) return
    await commitChecklist(displayedItems.filter((item) => !item.completed))
  }

  return (
    <section className={`${tripPanel} mt-6 block`} aria-labelledby="trip-checklist-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-[0.45rem] text-[1.5rem]" id="trip-checklist-title">
          <CheckSquare className="shrink-0 text-brand-700" size={20} aria-hidden="true" /> Trip checklist
        </h2>
        <span className="text-sm text-muted">
          {displayedItems.length ? `${doneCount} of ${displayedItems.length} done · ` : ''}Private unless shared
        </span>
      </div>
      {!readOnly && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => void addItem(event)}>
          <label className="grid min-w-[12rem] flex-1 gap-[0.35rem] font-semibold">
            New checklist item
            <input
              className={`${tripInput} w-full`}
              name="checklist_item"
              value={draftLabel}
              maxLength={120}
              placeholder="Book train tickets, pack rain jacket…"
              disabled={pending || full}
              onChange={(event) => {
                event.currentTarget.setCustomValidity('')
                setDraftLabel(event.currentTarget.value)
              }}
            />
          </label>
          <button className={btnNav} type="submit" disabled={pending || full}>
            <Plus size={16} aria-hidden="true" /> Add item
          </button>
        </form>
      )}
      {!readOnly && full && <p className="mt-2 text-sm text-muted" role="status">Checklist limit of 50 items reached.</p>}
      {displayedItems.length ? (
        <>
          <ul className="mt-3 divide-y divide-rule">
            {displayedItems.map((item, index) => (
              <li className="flex items-center gap-2 py-1.5" key={`${index}-${item.label}`}>
                <label className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 ${readOnly ? '' : 'cursor-pointer'}`}>
                  <input
                    className="checkbox checkbox-sm checkbox-primary shrink-0 rounded border-rule"
                    type="checkbox"
                    checked={item.completed}
                    disabled={readOnly || pending}
                    onChange={() => void toggleItem(index)}
                  />
                  <span className={item.completed ? 'wrap-anywhere text-muted line-through' : 'wrap-anywhere text-brand-900'}>
                    {item.label}
                  </span>
                </label>
                {!readOnly && (
                  <button
                    className={`${btnNav} w-11 shrink-0 justify-center px-0`}
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    disabled={pending}
                    onClick={() => void removeItem(index)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!readOnly && doneCount > 0 && (
            <button className={`${textLink} mt-2`} type="button" disabled={pending} onClick={() => void clearCompleted()}>
              Clear completed
            </button>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">
          {readOnly ? 'No checklist items added yet.' : 'Keep packing reminders, bookings, or pre-trip tasks here.'}
        </p>
      )}
    </section>
  )
}
