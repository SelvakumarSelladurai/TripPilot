import logoUrl from '@/assets/logo.svg'

export function BrandLogo({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-[0.65rem] whitespace-nowrap font-display text-[1.75rem] font-semibold tracking-[-0.06em] ${light ? 'text-paper' : 'text-brand-900'}`}>
      <img src={logoUrl} alt="" width={36} height={36} />
      <span>TripPilot</span>
    </span>
  )
}
