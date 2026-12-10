import logoUrl from '@/assets/logo.svg'

export function BrandLogo({ light = false }: { light?: boolean }) {
  return (
    <span className={`group inline-flex items-center gap-[0.65rem] whitespace-nowrap font-display text-[1.75rem] font-semibold tracking-[-0.06em] ${light ? 'text-paper' : 'text-brand-900'}`}>
      <img className="transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-3" src={logoUrl} alt="" width={36} height={36} />
      <span>TripPilot</span>
    </span>
  )
}
