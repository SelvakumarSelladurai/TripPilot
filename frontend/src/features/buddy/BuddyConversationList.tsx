import { Check, LoaderCircle, MessageSquare, Pencil, RotateCcw, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import { btnForest, btnNav, tripInput } from '@/utils/ui'

import { useBuddyConversation } from './conversation'

export function BuddyConversationList({
  compact = false,
  onSelectConversation,
  onNewChat,
  showNewChat = false,
}: {
  compact?: boolean
  onSelectConversation: () => void
  onNewChat?: () => void
  showNewChat?: boolean
}) {
  const {
    conversations,
    conversationsLoading,
    conversationsError,
    activeConversationId,
    pendingConversationIds,
    refreshConversations,
    resumeConversation,
    renameConversation,
    deleteConversation,
  } = useBuddyConversation()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function handleResume(conversationId: string) {
    setActionError(null)
    onSelectConversation()
    await resumeConversation(conversationId)
  }

  async function handleRenameSubmit(conversationId: string) {
    if (busyId) return
    setActionError(null)
    setBusyId(conversationId)
    const error = await renameConversation(conversationId, draftTitle)
    setBusyId(null)
    if (error) {
      setActionError(error)
      return
    }
    setEditingId(null)
  }

  async function handleDelete(conversationId: string) {
    if (busyId) return
    setActionError(null)
    setBusyId(conversationId)
    const error = await deleteConversation(conversationId)
    setBusyId(null)
    if (error) {
      setActionError(error)
      return
    }
    setConfirmDeleteId(null)
  }

  return (
    <div className="space-y-3" aria-label="Saved conversations">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold tracking-[0.06em] text-brand-700 uppercase">
          Saved conversations
        </h4>
        {showNewChat && onNewChat && (
          <button
            type="button"
            className={`${btnNav} min-h-9 px-3 py-1 text-xs`}
            onClick={onNewChat}
          >
            New chat
          </button>
        )}
      </div>

      {actionError && (
        <p className="rounded-lg border border-saffron-500/40 bg-saffron-100/70 px-3 py-2 text-xs font-medium text-brand-900" role="alert">
          {actionError}
        </p>
      )}

      {conversationsError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rule bg-sand/70 px-3 py-2.5 text-sm text-ink" role="alert">
          <span>{conversationsError}</span>
          <button type="button" className={`${btnNav} min-h-9 px-3 py-1 text-xs`} onClick={() => void refreshConversations()}>
            <RotateCcw size={14} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {conversationsLoading && conversations.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <LoaderCircle className="animate-spin motion-reduce:animate-none" size={15} aria-hidden="true" />
          Loading saved conversations…
        </p>
      ) : conversations.length === 0 && !conversationsError ? (
        <p className="rounded-xl border border-dashed border-rule bg-paper/70 px-3.5 py-3 text-sm text-muted">
          No saved conversations yet. Ask about a destination to start one.
        </p>
      ) : (
        <ul className="grid gap-2" aria-label="Saved conversation list">
          {conversations.map((conv) => {
            const isActive = conv.id === activeConversationId
            const isPending = pendingConversationIds.includes(conv.id)
            const isEditing = editingId === conv.id
            const isDeleting = confirmDeleteId === conv.id
            const isBusy = busyId === conv.id

            return (
              <li
                key={conv.id}
                className={`rounded-xl border p-2.5 transition-colors duration-200 ${isActive
                  ? 'border-brand-600 bg-brand-50/75'
                  : 'border-rule bg-paper/90 hover:border-brand-500/70'}`}
              >
                {isEditing ? (
                  <form
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void handleRenameSubmit(conv.id)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.stopPropagation()
                        setEditingId(null)
                        setActionError(null)
                      }
                    }}
                  >
                    <label className="sr-only" htmlFor={`rename-${conv.id}`}>Conversation title</label>
                    <input
                      id={`rename-${conv.id}`}
                      aria-label="Conversation title"
                      className={`${tripInput} min-h-9 min-w-0 flex-1 px-2.5 text-sm`}
                      type="text"
                      value={draftTitle}
                      onChange={(event) => setDraftTitle(event.target.value)}
                      maxLength={80}
                      required
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="submit"
                        disabled={isBusy || !draftTitle.trim()}
                        className={`${btnForest} min-h-9 px-3 py-1 text-xs`}
                      >
                        <Check size={14} aria-hidden="true" /> Save
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`${btnNav} min-h-9 px-2.5 py-1 text-xs`}
                        onClick={() => {
                          setEditingId(null)
                          setActionError(null)
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className={`truncate font-semibold text-brand-900 ${compact ? 'text-sm' : 'text-[0.95rem]'}`} title={conv.title}>
                        {conv.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare size={12} aria-hidden="true" />
                          {conv.turn_count} {conv.turn_count === 1 ? 'exchange' : 'exchanges'}
                        </span>
                        {isPending && (
                          <span className="font-semibold text-brand-700">Thinking…</span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {!isDeleting ? (
                        <>
                          <button
                            type="button"
                            className={`${btnNav} min-h-9 px-2.5 py-1 text-xs`}
                            aria-label={`Resume ${conv.title}`}
                            onClick={() => void handleResume(conv.id)}
                          >
                            {isActive ? 'Open' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-lg border border-rule text-brand-700 transition-colors hover:border-brand-600 hover:bg-brand-50"
                            aria-label={`Rename ${conv.title}`}
                            title="Rename"
                            onClick={() => {
                              setConfirmDeleteId(null)
                              setActionError(null)
                              setEditingId(conv.id)
                              setDraftTitle(conv.title)
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-lg border border-rule text-muted transition-colors hover:border-saffron-500 hover:bg-saffron-100/60 hover:text-brand-900"
                            aria-label={`Delete ${conv.title}`}
                            title="Delete"
                            onClick={() => {
                              setEditingId(null)
                              setActionError(null)
                              setConfirmDeleteId(conv.id)
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            className="btn min-h-9 rounded-full border-saffron-500 bg-saffron-500 px-3 py-1 text-xs font-bold text-ink hover:bg-saffron-500/90 disabled:opacity-60"
                            aria-label={`Delete permanently ${conv.title}`}
                            onClick={() => void handleDelete(conv.id)}
                          >
                            Delete permanently
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            className={`${btnNav} min-h-9 px-2.5 py-1 text-xs`}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            <X size={13} aria-hidden="true" /> Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
