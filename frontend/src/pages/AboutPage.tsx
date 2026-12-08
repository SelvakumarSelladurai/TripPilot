import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { DestinationPhoto } from '@/features/destinations/DestinationPhoto'
import { photographyCredits } from '@/features/destinations/destinationPhotos'
import { usePageTitle } from '@/hooks/usePageTitle'

export function AboutPage() {
  usePageTitle('About')

  return (
    <div className="container section-space">
      <section className="editorial-page">
        <div>
          <h1>About TripPilot</h1>
          <p className="editorial-lead">A travel guide for exploring Tamil Nadu at your own pace.</p>
          <p>TripPilot brings destination guides together with English and Tamil place names, local food, cultural highlights, and practical tips, so you can decide where to go and what to do when you arrive.</p>
          <Link className="button button--forest" to="/destinations">Explore destinations <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="editorial-page__photo"><DestinationPhoto slug="kodaikanal" variant="detail" /></div>
      </section>

      <section className="credits" id="photography" aria-labelledby="photography-title">
        <h2 id="photography-title">Photography credits</h2>
        <p>Photographs are sourced from Wikimedia Commons and resized and encoded as WebP. Some displays crop the photos to fit the frame.</p>
        <ul>
          {photographyCredits.map(([slug, photo]) => (
            <li id={`photo-${slug}`} key={slug}>
              <a href={photo.source}>{photo.alt}</a>
              <span>{photo.author} · <a href={photo.licenseUrl}>{photo.license}</a></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
