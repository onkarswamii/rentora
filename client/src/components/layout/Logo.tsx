import { Link } from 'react-router-dom'

/** Rentora mark: two overlapping rooflines — two people, one home. */
export function LogoMark({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill={onDark ? '#ffffff' : '#122039'} />
      <path d="M6 17.5 13 11l7 6.5V24H6z" fill="#18A699" />
      <path d="M12 17.5 19 11l7 6.5V24H12z" fill={onDark ? '#122039' : '#ffffff'} fillOpacity={onDark ? 1 : 0.92} />
      <path d="M12 17.5 13 16.6l7 6.5V24h-8z" fill="#0f7f75" />
    </svg>
  )
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="Rentora home">
      <LogoMark onDark={onDark} />
      <span className={`text-[1.2rem] font-extrabold tracking-tight ${onDark ? 'text-white' : 'text-navy'}`}>Rentora</span>
    </Link>
  )
}
