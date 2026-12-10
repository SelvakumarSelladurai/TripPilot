import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { photographyCredits } from '@/features/destinations/destinationPhotos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { btnForest, pageContainer, sectionSpace } from '@/utils/ui'

export function AboutPage() {
  usePageTitle('About')

  return (
    <div className={`${pageContainer} ${sectionSpace}`}>
      <section className="grid grid-cols-1 items-center gap-[clamp(1.5rem,5vw,4rem)] min-[711px]:grid-cols-2">
        <div className="motion-safe:animate-fade-up">
          <h1>About TripPilot</h1>
          <p className="mt-[0.85rem] max-w-[42rem] text-[clamp(1.15rem,2vw,1.55rem)] text-ink">
            A travel guide for exploring Tamil Nadu at your own pace.
          </p>
          <p className="mt-[0.85rem] max-w-[42rem] text-muted">
            TripPilot brings destination guides together with English and Tamil place names, local food, cultural highlights, and practical tips, so you can decide where to go and what to do when you arrive.
          </p>
          <Link className={`group ${btnForest} mt-[1.35rem]`} to="/destinations">
            Explore destinations <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="aspect-[1.24] overflow-hidden rounded-panel bg-brand-100 motion-safe:animate-scale-in">
          <DestinationPhoto slug="kodaikanal" variant="detail" imgClassName="transition-transform duration-700 ease-out hover:scale-[1.03]" />
        </div>
      </section>

      <section className="credits mt-section motion-safe:animate-fade-up" id="photography" aria-labelledby="photography-title">
        <h2 id="photography-title">Photography credits</h2>
        <p className="mt-3 mb-[1.4rem] text-muted">
          Photographs are sourced from Wikimedia Commons and resized and encoded as WebP. Some displays crop the photos to fit the frame.
        </p>
        <ul className="grid grid-cols-1 gap-x-8 min-[711px]:grid-cols-2">
          {photographyCredits.map(([slug, photo]) => (
            <li
              className="flex scroll-mt-4 flex-col gap-[0.2rem] border-t border-rule py-[0.65rem] transition-colors duration-200 hover:bg-brand-50/45 target:bg-brand-50"
              id={`photo-${slug}`}
              key={slug}
            >
              <a className="text-brand-700 underline underline-offset-[0.18em]" href={photo.source}>{photo.alt}</a>
              <span className="text-[0.9rem] text-muted">
                {photo.author} · <a className="text-brand-700 underline underline-offset-[0.18em]" href={photo.licenseUrl}>{photo.license}</a>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
