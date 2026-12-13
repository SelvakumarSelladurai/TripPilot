import { getPhoto } from './destinationPhotos'

export function PhotoSource({ slug }: { slug: string }) {
  const photo = getPhoto(slug)
  if (!photo) return null
  return (
    <span className="text-xs leading-relaxed wrap-anywhere [&_a]:underline [&_a]:underline-offset-2">
      <a href={photo.source} aria-label={`Original image by ${photo.author}`}>{photo.author}</a>
      {' · '}<a href={photo.licenseUrl}>{photo.license}</a> · Resized
    </span>
  )
}
