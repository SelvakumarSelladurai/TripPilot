import { useEffect } from 'react'

import { loadHealth } from '@/features/health/healthSlice'
import { useAppDispatch, useAppSelector } from '@/hooks/store'

type Tone = 'ok' | 'warn' | 'down' | 'pending'

const toneClasses: Record<Tone, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  down: 'bg-rose-500',
  pending: 'bg-slate-300 animate-pulse',
}

function StatusRow({ label, tone, value }: { label: string; tone: Tone; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm text-slate-600">{label}</span>
      <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
        <span aria-hidden className={`size-2.5 rounded-full ${toneClasses[tone]}`} />
        {value}
      </span>
    </div>
  )
}

/** Small platform-status card backed by GET /api/health. */
export function SystemStatus() {
  const dispatch = useAppDispatch()
  const { requestStatus, report, error } = useAppSelector((state) => state.health)

  useEffect(() => {
    const request = dispatch(loadHealth())
    return () => request.abort()
  }, [dispatch])

  const pending = requestStatus === 'idle' || requestStatus === 'loading'
  const apiTone: Tone = pending ? 'pending' : report ? 'ok' : 'down'
  const dbTone: Tone = pending
    ? 'pending'
    : report?.database.status === 'ok'
      ? 'ok'
      : report
        ? 'warn'
        : 'down'

  return (
    <section
      aria-labelledby="system-status-heading"
      className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm backdrop-blur"
    >
      <h2 id="system-status-heading" className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
        Platform status
      </h2>
      <div className="mt-2 divide-y divide-slate-100" aria-live="polite">
        <StatusRow
          label="API"
          tone={apiTone}
          value={pending ? 'Checking…' : report ? `Online · v${report.version}` : 'Unreachable'}
        />
        <StatusRow
          label="Database"
          tone={dbTone}
          value={
            pending
              ? 'Checking…'
              : report?.database.status === 'ok'
                ? `Connected · ${report.database.latency_ms ?? 0} ms`
                : report
                  ? 'Unavailable'
                  : 'Unknown'
          }
        />
      </div>
      {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
      <button
        type="button"
        onClick={() => void dispatch(loadHealth())}
        disabled={pending}
        className="mt-4 text-sm font-medium text-brand-700 hover:text-brand-900 disabled:opacity-50"
      >
        Refresh
      </button>
    </section>
  )
}
