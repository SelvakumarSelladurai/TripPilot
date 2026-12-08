import { MapPin } from 'lucide-react'

import { getPhoto } from './destinationPhotos'

interface DestinationPhotoProps {
  slug: string
  variant: 'card' | 'hero' | 'detail'
}

export function DestinationPhoto({ slug, variant }: DestinationPhotoProps) {
  const photo = getPhoto(slug)
  if (!photo) {
    return <span className="photo-fallback" aria-hidden="true"><MapPin size={36} /></span>
  }

  return (
    <picture>
      <source
        media={variant === 'card' ? '(max-resolution: 1.5dppx)' : '(max-width: 720px)'}
        srcSet={photo.small}
      />
      <img
        src={photo.src}
        alt={photo.alt}
        loading={variant === 'card' ? 'lazy' : 'eager'}
        fetchPriority={variant === 'hero' ? 'high' : 'auto'}
        decoding="async"
      />
    </picture>
  )
}
