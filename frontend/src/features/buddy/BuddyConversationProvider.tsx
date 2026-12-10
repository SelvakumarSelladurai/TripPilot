import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { ApiError } from '@/services/apiClient'
import {
  askBuddy,
  createBuddyConversation,
  deleteBuddyConversation,
  fetchBuddyConversation,
  fetchBuddyConversations,
  renameBuddyConversation,
  sendBuddyConversationTurn,
} from '@/services/buddyService'
import type { Account } from '@/types/auth'
import type { BuddyConversationSummary } from '@/types/buddy'
import type { Destination } from '@/types/destinations'

import { BuddyConversationContext } from './conversation'
import type { BuddyTurn } from './conversation'

const contextLimit = 5
const newChatDraftKey = '__new__'

interface ThreadState {
  turns: BuddyTurn[]
  persisted: boolean
  loaded: boolean
  loading: boolean
  error: string | null
}

function createUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function upsertConversation(
  list: BuddyConversationSummary[],
  item: BuddyConversationSummary,
): BuddyConversationSummary[] {
  const next = [item, ...list.filter((entry) => entry.id !== item.id)]
  return next.sort((a, b) => {
    const timeDiff = Date.parse(b.updated_at) - Date.parse(a.updated_at)
    return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id)
  })
}

export function BuddyConversationProvider({
  children,
  account,
  state,
  regionName,
  destination,
}: {
  children: ReactNode
  account: Promise<Account | null>
  state: string
  regionName?: string
  destination?: Destination
}) {
  const [resolvedAccount, setResolvedAccount] = useState<{ loaded: boolean; username: string | null }>({
    loaded: false,
    username: null,
  })
  const [sessionExpired, setSessionExpired] = useState(false)
  const [conversations, setConversations] = useState<BuddyConversationSummary[]>([])
  const [conversationsLoading, setConversationsLoading] = useState(false)
  const [conversationsError, setConversationsError] = useState<string | null>(null)
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [threads, setThreads] = useState<Record<string, ThreadState>>({})
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pendingConversationIds, setPendingConversationIds] = useState<string[]>([])

  const accountRef = useRef(resolvedAccount)
  const accountPromiseRef = useRef(account)
  accountPromiseRef.current = account
  const threadsRef = useRef(threads)
  threadsRef.current = threads
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts
  const controllersRef = useRef<Map<string, { controller: AbortController; turn: BuddyTurn }>>(new Map())
  const listControllerRef = useRef<AbortController | null>(null)
  const resumeControllerRef = useRef<AbortController | null>(null)
  // `undefined` until the first account loader promise settles so early typing/submitting isn't wiped.
  const lastUsernameRef = useRef<string | null | undefined>(undefined)

  const abortAllRequests = useCallback(() => {
    for (const { controller } of controllersRef.current.values()) {
      controller.abort()
    }
    controllersRef.current.clear()
    listControllerRef.current?.abort()
    listControllerRef.current = null
    resumeControllerRef.current?.abort()
    resumeControllerRef.current = null
  }, [])

  useEffect(() => () => abortAllRequests(), [abortAllRequests])

  const refreshConversations = useCallback(async () => {
    const username = accountRef.current.username
    if (!username) return
    listControllerRef.current?.abort()
    const controller = new AbortController()
    listControllerRef.current = controller
    setConversationsLoading(true)
    setConversationsError(null)
    try {
      const items = await fetchBuddyConversations(controller.signal)
      if (controller.signal.aborted || accountRef.current.username !== username) return
      setConversations(items)
      setSessionExpired(false)
    } catch (error) {
      if (controller.signal.aborted || accountRef.current.username !== username) return
      if (error instanceof ApiError && error.status === 401) {
        setSessionExpired(true)
        setConversations([])
      } else {
        setConversationsError('Couldn’t load saved conversations.')
      }
    } finally {
      if (listControllerRef.current === controller) {
        listControllerRef.current = null
        setConversationsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    account.then(
      (session) => {
        if (cancelled) return
        const nextUsername = session?.username ?? null
        const prevUsername = lastUsernameRef.current
        lastUsernameRef.current = nextUsername
        const nextState = { loaded: true, username: nextUsername }
        accountRef.current = nextState
        setResolvedAccount(nextState)

        if (prevUsername !== undefined && prevUsername !== nextUsername) {
          abortAllRequests()
          setThreads({})
          setDrafts({})
          setPendingConversationIds([])
          setActiveConversationId(null)
          setConversations([])
          setSessionExpired(false)
          setConversationsError(null)
        }
        if (nextUsername) {
          void refreshConversations()
        }
      },
      () => {
        if (cancelled) return
        const prevUsername = lastUsernameRef.current
        lastUsernameRef.current = null
        const nextState = { loaded: true, username: null }
        accountRef.current = nextState
        setResolvedAccount(nextState)
        if (prevUsername !== undefined && prevUsername !== null) {
          abortAllRequests()
          setThreads({})
          setDrafts({})
          setPendingConversationIds([])
          setActiveConversationId(null)
          setConversations([])
          setSessionExpired(false)
          setConversationsError(null)
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [account, abortAllRequests, refreshConversations])

  const signedIn = resolvedAccount.username !== null
  const activeThread = activeConversationId ? threads[activeConversationId] : undefined
  const turns = activeThread?.turns ?? []
  const draftKey = activeConversationId ?? newChatDraftKey
  const message = drafts[draftKey] ?? ''
  const pending = activeConversationId ? pendingConversationIds.includes(activeConversationId) : false
  const followUp = turns.filter((turn) => turn.answer && !turn.answer.preserve_destination_context).at(-1)?.answer
  const activeConversationTitle = activeConversationId
    ? conversations.find((entry) => entry.id === activeConversationId)?.title ?? null
    : null

  function setMessage(next: string) {
    setDrafts((prev) => {
      const updated = { ...prev, [draftKey]: next }
      draftsRef.current = updated
      return updated
    })
  }

  function replaceTurn(threadKey: string, turn: BuddyTurn, markPersisted = false) {
    setThreads((prev) => {
      const existing = prev[threadKey]
      if (!existing) return prev
      const hasTurn = existing.turns.some((entry) => entry.id === turn.id)
      const next = {
        ...prev,
        [threadKey]: {
          ...existing,
          persisted: markPersisted || existing.persisted,
          turns: hasTurn
            ? existing.turns.map((entry) => (entry.id === turn.id ? turn : entry))
            : [...existing.turns, turn],
        },
      }
      threadsRef.current = next
      return next
    })
  }

  async function send(threadKey: string, turn: BuddyTurn) {
    const controller = new AbortController()
    controllersRef.current.set(threadKey, { controller, turn })
    setPendingConversationIds((prev) => (prev.includes(threadKey) ? prev : [...prev, threadKey]))

    try {
      if (!accountRef.current.loaded) {
        await accountPromiseRef.current.catch(() => null)
        if (controller.signal.aborted) return
      }

      const activeUsername = accountRef.current.username
      if (!activeUsername) {
        const answer = await askBuddy(turn.request, controller.signal)
        if (!controller.signal.aborted) replaceTurn(threadKey, { ...turn, answer })
        return
      }

      const isPersisted = Boolean(threadsRef.current[threadKey]?.persisted)
      const result = isPersisted
        ? await sendBuddyConversationTurn(threadKey, { ...turn.request, turn_id: turn.id }, controller.signal)
        : await createBuddyConversation({ id: threadKey, turn_id: turn.id, ...turn.request }, controller.signal)

      if (controller.signal.aborted || accountRef.current.username !== activeUsername) return
      replaceTurn(
        threadKey,
        { id: result.turn.id, request: result.turn.request, answer: result.turn.answer },
        true,
      )
      setConversations((prev) => upsertConversation(prev, result.conversation))
      setSessionExpired(false)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        setSessionExpired(true)
      } else if (error instanceof ApiError && error.status === 404) {
        setConversations((prev) => prev.filter((item) => item.id !== threadKey))
        setThreads((prev) => {
          const existing = prev[threadKey]
          if (!existing) return prev
          return {
            ...prev,
            [threadKey]: {
              ...existing,
              error: 'This conversation is no longer available. Start a new chat to continue.',
            },
          }
        })
      }
      replaceTurn(threadKey, { ...turn, interrupted: 'failed' })
    } finally {
      if (controllersRef.current.get(threadKey)?.controller === controller) {
        controllersRef.current.delete(threadKey)
        setPendingConversationIds((prev) => prev.filter((id) => id !== threadKey))
      }
    }
  }

  function ask(question: string) {
    const cleaned = question.trim()
    if (!cleaned) return

    const targetKey = activeConversationId ?? createUuid()
    if (controllersRef.current.has(targetKey)) return

    const existingTurns = threadsRef.current[targetKey]?.turns ?? []
    const currentFollowUp = existingTurns
      .filter((turn) => turn.answer && !turn.answer.preserve_destination_context)
      .at(-1)?.answer
    const slugs = currentFollowUp
      ? currentFollowUp.guides.map(({ slug }) => slug)
      : destination
        ? [destination.slug]
        : []

    const turn: BuddyTurn = {
      id: createUuid(),
      request: {
        message: cleaned,
        previous_destination_slug: slugs.length === 1 ? slugs[0] : undefined,
        previous_destination_slugs: slugs.length > 1 && slugs.length <= contextLimit ? slugs : undefined,
      },
    }

    if (!activeConversationId) {
      setActiveConversationId(targetKey)
    }

    setThreads((prev) => {
      const existing = prev[targetKey]
      const updatedThread: ThreadState = existing
        ? { ...existing, error: null, turns: [...existing.turns, turn] }
        : { turns: [turn], persisted: false, loaded: true, loading: false, error: null }
      const next = { ...prev, [targetKey]: updatedThread }
      threadsRef.current = next
      return next
    })

    // A suggestion can be sent while the traveler is still composing another question.
    const currentDraft = draftsRef.current[draftKey] ?? ''
    if (cleaned === currentDraft.trim()) {
      setDrafts((prev) => {
        const next = { ...prev, [targetKey]: '', [newChatDraftKey]: '' }
        draftsRef.current = next
        return next
      })
    } else if (!activeConversationId && currentDraft) {
      setDrafts((prev) => {
        const next = { ...prev, [targetKey]: currentDraft, [newChatDraftKey]: '' }
        draftsRef.current = next
        return next
      })
    }

    void send(targetKey, turn)
  }

  function retry(turn: BuddyTurn) {
    const targetKey = activeConversationId
    if (!targetKey || controllersRef.current.has(targetKey)) return
    const retried: BuddyTurn = { ...turn, interrupted: undefined }
    replaceTurn(targetKey, retried)
    void send(targetKey, retried)
  }

  function stop() {
    const targetKey = activeConversationId
    if (!targetKey) return
    const active = controllersRef.current.get(targetKey)
    if (!active) return
    active.controller.abort()
    controllersRef.current.delete(targetKey)
    setPendingConversationIds((prev) => prev.filter((id) => id !== targetKey))
    replaceTurn(targetKey, { ...active.turn, interrupted: 'stopped' })
  }

  function reset() {
    if (accountRef.current.username === null) {
      stop()
      if (activeConversationId) {
        const currentId = activeConversationId
        setThreads((prev) => {
          const next = { ...prev }
          delete next[currentId]
          threadsRef.current = next
          return next
        })
      }
      setActiveConversationId(null)
      setDrafts((prev) => {
        const next = { ...prev, [newChatDraftKey]: '' }
        draftsRef.current = next
        return next
      })
      return
    }
    resumeControllerRef.current?.abort()
    resumeControllerRef.current = null
    setActiveConversationId(null)
    setDrafts((prev) => {
      const next = { ...prev, [newChatDraftKey]: '' }
      draftsRef.current = next
      return next
    })
  }

  async function resumeConversation(conversationId: string) {
    const expectedUsername = accountRef.current.username
    if (!expectedUsername) return
    setActiveConversationId(conversationId)

    const existing = threadsRef.current[conversationId]
    if (
      controllersRef.current.has(conversationId)
      || (existing?.loaded && !existing.error && existing.turns.some((turn) => turn.interrupted))
    ) {
      return
    }

    resumeControllerRef.current?.abort()
    const controller = new AbortController()
    resumeControllerRef.current = controller

    setThreads((prev) => ({
      ...prev,
      [conversationId]: {
        turns: prev[conversationId]?.turns ?? [],
        persisted: true,
        loaded: prev[conversationId]?.loaded ?? false,
        loading: true,
        error: null,
      },
    }))

    try {
      const detail = await fetchBuddyConversation(conversationId, controller.signal)
      if (controller.signal.aborted || accountRef.current.username !== expectedUsername) return
      setThreads((prev) => ({
        ...prev,
        [conversationId]: {
          turns: detail.turns.map((saved) => ({
            id: saved.id,
            request: saved.request,
            answer: saved.answer,
          })),
          persisted: true,
          loaded: true,
          loading: false,
          error: null,
        },
      }))
      setConversations((prev) => upsertConversation(prev, {
        id: detail.id,
        title: detail.title,
        turn_count: detail.turn_count,
        updated_at: detail.updated_at,
      }))
      setSessionExpired(false)
    } catch (error) {
      if (controller.signal.aborted || accountRef.current.username !== expectedUsername) return
      if (error instanceof ApiError && error.status === 401) {
        setSessionExpired(true)
        setThreads((prev) => ({
          ...prev,
          [conversationId]: {
            turns: prev[conversationId]?.turns ?? [],
            persisted: true,
            loaded: false,
            loading: false,
            error: 'Your session expired. Sign in again to open saved conversations.',
          },
        }))
        return
      }
      if (error instanceof ApiError && error.status === 404) {
        setConversations((prev) => prev.filter((item) => item.id !== conversationId))
      }
      setThreads((prev) => ({
        ...prev,
        [conversationId]: {
          turns: prev[conversationId]?.turns ?? [],
          persisted: true,
          loaded: false,
          loading: false,
          error: error instanceof ApiError && error.status === 404
            ? 'This conversation was deleted or is no longer available.'
            : 'Couldn’t load this conversation.',
        },
      }))
    } finally {
      if (resumeControllerRef.current === controller) {
        resumeControllerRef.current = null
      }
    }
  }

  async function renameConversation(conversationId: string, title: string): Promise<string | null> {
    const cleaned = title.trim()
    if (!cleaned) return 'Enter a conversation title.'
    try {
      const updated = await renameBuddyConversation(conversationId, cleaned)
      setConversations((prev) => upsertConversation(prev, updated))
      setSessionExpired(false)
      return null
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSessionExpired(true)
        return 'Your session expired. Sign in again to rename conversations.'
      }
      if (error instanceof ApiError && error.status === 404) {
        setConversations((prev) => prev.filter((item) => item.id !== conversationId))
        if (activeConversationId === conversationId) setActiveConversationId(null)
        return 'This conversation was already deleted.'
      }
      if (error instanceof ApiError && error.status === 422) {
        return 'Use up to 80 characters without control characters.'
      }
      return 'Couldn’t rename this conversation. Try again.'
    }
  }

  async function deleteConversation(conversationId: string): Promise<string | null> {
    try {
      await deleteBuddyConversation(conversationId)
      const activeRequest = controllersRef.current.get(conversationId)
      if (activeRequest) {
        activeRequest.controller.abort()
        controllersRef.current.delete(conversationId)
        setPendingConversationIds((prev) => prev.filter((id) => id !== conversationId))
      }
      setConversations((prev) => prev.filter((item) => item.id !== conversationId))
      setThreads((prev) => {
        const next = { ...prev }
        delete next[conversationId]
        return next
      })
      setDrafts((prev) => {
        const next = { ...prev }
        delete next[conversationId]
        return next
      })
      if (activeConversationId === conversationId) setActiveConversationId(null)
      setSessionExpired(false)
      return null
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSessionExpired(true)
        return 'Your session expired. Sign in again to delete conversations.'
      }
      if (error instanceof ApiError && error.status === 404) {
        setConversations((prev) => prev.filter((item) => item.id !== conversationId))
        if (activeConversationId === conversationId) setActiveConversationId(null)
        return null
      }
      return 'Couldn’t delete this conversation. Try again.'
    }
  }

  return (
    <BuddyConversationContext.Provider value={{
      signedIn,
      username: resolvedAccount.username,
      sessionExpired,
      conversations,
      conversationsLoading,
      conversationsError,
      activeConversationId,
      activeConversationTitle,
      conversationLoading: activeThread?.loading ?? false,
      conversationError: activeThread?.error ?? null,
      pendingConversationIds,
      turns,
      message,
      setMessage,
      pending,
      followUp,
      state,
      regionName,
      destination,
      ask,
      retry,
      stop,
      reset,
      refreshConversations,
      resumeConversation,
      renameConversation,
      deleteConversation,
    }}>
      {children}
    </BuddyConversationContext.Provider>
  )
}
