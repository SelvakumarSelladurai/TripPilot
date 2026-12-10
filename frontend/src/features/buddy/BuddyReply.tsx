import { ArrowUpRight, BookOpen, RotateCcw, Sparkles } from 'lucide-react'
import { Link } from 'react-router'

import { tripDraftPath } from '@/features/auth/signInNavigation'
import { btnNav, cardHover, textLink } from '@/utils/ui'

import type { BuddyTurn } from './conversation'

export function BuddyReply({ turn, pending, onRetry, onNavigate }: {
  turn: BuddyTurn
  pending: boolean
  onRetry: () => void
  onNavigate?: () => void
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 motion-safe:animate-chat-enter">
      <span className="grid size-8 place-items-center rounded-xl border border-saffron-100 bg-saffron-100/55 text-brand-700" aria-hidden="true">
        <Sparkles size={16} />
      </span>
      <div className="min-w-0">
        <p className="mb-1 text-xs font-bold text-brand-700">Travel Buddy</p>
        <div className="rounded-2xl rounded-tl-sm border border-brand-100 bg-brand-50/65 px-3.5 py-3 text-sm leading-relaxed text-ink sm:text-base">
          {turn.answer ? (
            <>
              <p className="whitespace-pre-line">{turn.answer.message}</p>
              {turn.answer.offer_trip_draft && (
                <Link className={`${textLink} mt-2`} to={tripDraftPath} state={{ prompt: turn.request.message }} onClick={onNavigate}>
                  Review trip draft <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
              {turn.answer.guides.length > 0 && (
                <div className="mt-3 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
                  {turn.answer.guides.map((guide, index) => (
                    <div
                      style={{ animationDelay: `${index * 60}ms` }}
                      className={`group min-w-0 rounded-xl border border-brand-100 bg-paper p-3 ${cardHover} motion-safe:animate-card-enter`}
                      key={guide.slug}
                    >
                      <div className="flex items-start gap-2">
                        <BookOpen className="mt-0.5 shrink-0 text-brand-600 transition-transform duration-200 group-hover:scale-110" size={16} aria-hidden="true" />
                        <h3 className="text-[1.25rem] text-brand-900">{guide.name}</h3>
                      </div>
                      {guide.sections.map((section) => (
                        <div className="mt-2.5 text-sm" key={section.title}>
                          <h4 className="font-bold">{section.title}</h4>
                          <ul className="mt-0.5 list-disc space-y-0.5 ps-4 text-muted marker:text-brand-500">
                            {section.items.map((item) => <li key={item}>{item}</li>)}
                          </ul>
                        </div>
                      ))}
                      <Link className={`${textLink} mt-1.5 text-sm`} to={`/destinations/${guide.slug}`} onClick={onNavigate}>
                        {guide.name} guide <ArrowUpRight className="shrink-0" size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : turn.interrupted ? (
            <>
              <p>{turn.interrupted === 'stopped' ? 'Response stopped.' : 'Travel Buddy couldn’t load an answer. Try again.'}</p>
              <button className={`${btnNav} mt-2`} type="button" disabled={pending} onClick={onRetry}>
                <RotateCcw size={15} aria-hidden="true" /> Retry
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2 font-semibold text-brand-700" role="status">
              <span>Travel Buddy is thinking</span>
              <span className="buddy-thinking-dots inline-flex items-center gap-[0.23rem]" aria-hidden="true">
                <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot motion-reduce:animate-none" />
                <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot [animation-delay:0.15s] motion-reduce:animate-none" />
                <i className="size-[0.33rem] rounded-full bg-current animate-buddy-dot [animation-delay:0.3s] motion-reduce:animate-none" />
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
