import { MapPin } from 'lucide-react'

import { getPhoto } from './destinationPhotos'

interface DestinationPhotoProps {
  slug: string
  variant: 'card' | 'hero' | 'detail'
  imgClassName?: string
}

export function DestinationPhoto({ slug, variant, imgClassName = '' }: DestinationPhotoProps) {
  const photo = getPhoto(slug)
  if (!photo) {
    return (
      <span className="grid h-full w-full place-items-center text-brand-600" aria-hidden="true">
        <MapPin size={36} />
      </span>
    )
  }

  return (
    <picture className="block h-full min-h-0 w-full">
      <source
        media={variant === 'card' ? '(max-resolution: 1.5dppx)' : '(max-width: 720px)'}
        srcSet={photo.small}
      />
      <img
        className={`h-full w-full object-cover ${imgClassName}`.trim()}
        src={photo.src}
        alt={photo.alt}
        loading={variant === 'card' ? 'lazy' : 'eager'}
        fetchPriority={variant === 'hero' ? 'high' : 'auto'}
        decoding="async"
      />
    </picture>
  )
}
