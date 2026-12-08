import logoUrl from '@/assets/logo.svg'

export function BrandLogo() {
  return (
    <span className="wordmark">
      <img src={logoUrl} alt="" width={36} height={36} />
      <span>TripPilot</span>
    </span>
  )
}
