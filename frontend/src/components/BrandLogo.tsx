import logoUrl from '@/assets/logo.svg'

export function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <img src={logoUrl} alt="" className="size-8" width={32} height={32} />
      <span className="text-lg font-bold tracking-tight text-slate-900">
        Trip<span className="text-brand-700">Pilot</span>
      </span>
    </span>
  )
}
