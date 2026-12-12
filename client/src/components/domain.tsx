import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart, MapPin, BedDouble, CalendarDays, Sofa, ImageOff, GraduationCap, Wallet, Flag, UserPlus, Check, Clock, MessageSquare } from 'lucide-react'
import { api } from '../lib/api'
import { inr, label, budgetRange, monthYear, date, yearLabel, options } from '../lib/format'
import type { MatchFactor, PropertyData, StudentCardData } from '../lib/types'
import { Avatar, Button, Pill, VerifiedBadge, cx, Modal, Select, Textarea } from './ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from './ui/Toast'

export const FACTOR_COLORS: Record<string, string> = {
  budget: 'var(--color-f1)',
  location: 'var(--color-f2)',
  lifestyle: 'var(--color-f3)',
  moveIn: 'var(--color-f4)',
  accommodation: 'var(--color-f5)',
}

/** Circular compatibility estimate. */
export function ScoreRing({ score, size = 52 }: { score: number; size?: number }) {
  const r = size / 2 - 4
  const c = 2 * Math.PI * r
  const tone = score >= 70 ? '#18A699' : score >= 45 ? '#e0a124' : '#9aa8bb'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title="Compatibility estimate">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e7edf4" strokeWidth={5} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[15px] font-extrabold text-navy">
        {score}
        <span className="sr-only">% compatibility estimate</span>
      </span>
    </div>
  )
}

/** Factor-by-factor breakdown of a match. */
export function MatchBreakdown({ factors, score }: { factors: MatchFactor[]; score: number }) {
  const total = factors.reduce((s, f) => s + f.weight, 0)
  return (
    <div>
      <div className="flex items-center gap-4">
        <ScoreRing score={score} size={64} />
        <div>
          <p className="font-bold text-navy">Compatibility estimate</p>
          <p className="text-sm text-slate-soft">Based on what you both shared. It’s a starting point, not a guarantee you’ll get along.</p>
        </div>
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#e7edf4]" aria-hidden>
        {factors.map((f) => (
          <div key={f.factor} style={{ width: `${(f.weight / total) * 100}%` }} className="h-full border-r-2 border-white last:border-r-0">
            <div className="h-full" style={{ width: `${f.value * 100}%`, background: FACTOR_COLORS[f.factor] }} />
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {factors.map((f) => (
          <li key={f.factor} className="flex items-start gap-3 text-sm">
            <span className="mt-1.5 size-2.5 shrink-0 rounded-sm" style={{ background: FACTOR_COLORS[f.factor] }} aria-hidden />
            <span className="flex-1">
              <span className="font-semibold text-navy">{f.label}</span> <span className="text-slate-soft">({f.weight}%)</span>
              <span className={cx('block', f.known ? 'text-ink' : 'text-slate-soft italic')}>{f.note}</span>
            </span>
            <span className="font-semibold tabular-nums text-navy">{f.known ? `${Math.round(f.value * 100)}%` : '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SaveButton({ saved, onToggle, loading, label: l = 'Save' }: { saved: boolean; onToggle: () => void; loading?: boolean; label?: string }) {
  return (
    <button
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onToggle()
      }}
      disabled={loading}
      aria-pressed={saved}
      aria-label={saved ? `Remove from saved` : l}
      className={cx(
        'grid size-9 place-items-center rounded-full border transition-colors',
        saved ? 'border-teal bg-teal text-white' : 'border-line bg-white/95 text-navy hover:border-navy/30',
      )}
    >
      <Heart className={cx('size-4', saved && 'fill-current')} />
    </button>
  )
}

export function useSaveProperty() {
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const navigate = useNavigate()
  const m = useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }) => api(`/favourites/properties/${id}`, { method: saved ? 'DELETE' : 'PUT' }),
    onSuccess: (_d, v) => {
      toast.success(v.saved ? 'Removed from saved properties' : 'Saved to your properties')
      qc.invalidateQueries({ queryKey: ['properties'] })
      qc.invalidateQueries({ queryKey: ['property', v.id] })
      qc.invalidateQueries({ queryKey: ['saved-properties'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return {
    toggle: (id: string, saved: boolean) => {
      if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`)
      if (user.role !== 'STUDENT') return toast.error('Saving properties is available for student accounts.')
      m.mutate({ id, saved })
    },
    pending: m.isPending,
  }
}

export function PropertyCard({ p, showSave = true }: { p: PropertyData; showSave?: boolean }) {
  const save = useSaveProperty()
  const img = p.images[0]
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[16px] border border-line bg-white transition-shadow hover:shadow-[var(--shadow-card)]">
      <div className="relative aspect-[4/3] bg-mist">
        {img ? (
          <img src={img.url} alt={img.altText ?? p.title} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-slate-soft">
            <ImageOff className="size-6" aria-hidden />
            <span className="sr-only">No photos yet</span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Pill tone="navy">{label('propertyType', p.propertyType)}</Pill>
          {p.isFeatured && <Pill tone="teal">Featured</Pill>}
        </div>
        {showSave && (
          <div className="absolute right-3 top-3">
            <SaveButton saved={Boolean(p.saved)} onToggle={() => save.toggle(p.id, Boolean(p.saved))} loading={save.pending} label={`Save ${p.title}`} />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xl font-extrabold text-navy">
            {inr(p.rent)}
            <span className="text-sm font-medium text-slate-soft">/month</span>
          </p>
          <p className="text-xs text-slate-soft">Deposit {inr(p.deposit)}</p>
        </div>
        <h3 className="text-base font-bold leading-snug">
          <Link to={`/properties/${p.id}`} className="after:absolute after:inset-0 hover:text-teal-700">
            {p.title}
          </Link>
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-slate-soft">
          <MapPin className="size-4 shrink-0" aria-hidden />
          {p.location.name}, {p.location.city}
          {p.nearbyCollege && <span className="truncate">, near {p.nearbyCollege.shortName ?? p.nearbyCollege.name}</span>}
        </p>
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-ink">
          <span className="flex items-center gap-1.5">
            <BedDouble className="size-4 text-slate-soft" aria-hidden />
            {p.availableRooms} of {p.bedrooms} room{p.bedrooms === 1 ? '' : 's'} free
          </span>
          <span className="flex items-center gap-1.5">
            <Sofa className="size-4 text-slate-soft" aria-hidden />
            {label('furnishing', p.furnishing)}
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-4 text-slate-soft" aria-hidden />
            From {date(p.availableFrom, { day: 'numeric', month: 'short' })}
          </span>
        </div>
        {p.owner && (
          <p className="flex items-center gap-2 text-xs text-slate-soft">
            Listed by {p.owner.displayName}
            {p.owner.verified && <VerifiedBadge label="Verified owner" />}
          </p>
        )}
      </div>
    </article>
  )
}

export function useStudentActions() {
  const qc = useQueryClient()
  const toast = useToast()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['roommates'] })
    qc.invalidateQueries({ queryKey: ['student'] })
    qc.invalidateQueries({ queryKey: ['saved-students'] })
    qc.invalidateQueries({ queryKey: ['connections'] })
  }
  const save = useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }) => api(`/favourites/students/${id}`, { method: saved ? 'DELETE' : 'PUT' }),
    onSuccess: (_d, v) => {
      toast.success(v.saved ? 'Removed from saved roommates' : 'Profile saved')
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const connect = useMutation({
    mutationFn: ({ id, message }: { id: string; message?: string }) => api<{ autoAccepted?: boolean }>('/connections', { body: { receiverId: id, message } }),
    onSuccess: (d) => {
      toast.success(d.autoAccepted ? 'You’re connected. You can message each other now.' : 'Connection request sent')
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { save, connect }
}

export function ConnectDialog({ open, onClose, name, onSend, loading }: { open: boolean; onClose: () => void; name: string; onSend: (msg: string) => void; loading: boolean }) {
  const [msg, setMsg] = useState('')
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Connect with ${name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} onClick={() => onSend(msg)}>
            Send request
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-soft">Once {name} accepts, you can message each other. Your email and phone number stay private.</p>
      <Textarea label="Add a short note (optional)" maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Hi! I’m also looking for a shared flat near Lohegaon from June." />
    </Modal>
  )
}

export function StudentCard({ s }: { s: StudentCardData }) {
  const { save, connect } = useStudentActions()
  const [dialog, setDialog] = useState(false)
  const navigate = useNavigate()
  const conn = s.connection
  return (
    <article className="relative flex flex-col gap-4 rounded-[16px] border border-line bg-white p-5 transition-shadow hover:shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <Avatar src={s.photoUrl} name={s.displayName} size={56} />
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold">
            <Link to={`/students/${s.userId}`} className="hover:text-teal-700">
              {s.displayName}
            </Link>
            {s.verified && <VerifiedBadge />}
          </h3>
          <p className="flex items-center gap-1.5 truncate text-sm text-slate-soft">
            <GraduationCap className="size-4 shrink-0" aria-hidden />
            {[s.college?.shortName ?? s.college?.name, s.course, yearLabel(s.yearOfStudy)].filter(Boolean).join(', ') || 'College not shared'}
          </p>
        </div>
        {s.compatibility && <ScoreRing score={s.compatibility.score} />}
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-slate-soft">Budget</dt>
          <dd className="flex items-center gap-1 font-semibold text-navy">
            <Wallet className="size-3.5 text-slate-soft" aria-hidden />
            {budgetRange(s.budgetMin, s.budgetMax)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-soft">Preferred area</dt>
          <dd className="flex items-center gap-1 truncate font-semibold text-navy">
            <MapPin className="size-3.5 text-slate-soft" aria-hidden />
            {s.preferredLocation?.name ?? 'Not set'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-soft">Move-in</dt>
          <dd className="font-semibold text-navy">{monthYear(s.moveInDate)}</dd>
        </div>
        <div>
          <dt className="text-slate-soft">Looking for</dt>
          <dd className="font-semibold text-navy">{s.accommodationType ? label('accommodationType', s.accommodationType) : 'Not set'}</dd>
        </div>
      </dl>

      {s.bio && <p className="line-clamp-2 text-sm text-ink/90">{s.bio}</p>}
      {s.compatibility && s.compatibility.highlights.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Why you might match">
          {s.compatibility.highlights.map((h) => (
            <li key={h}>
              <Pill tone="teal">{h}</Pill>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button variant="secondary" size="sm" onClick={() => navigate(`/students/${s.userId}`)}>
          View profile
        </Button>
        {!conn && (
          <Button size="sm" onClick={() => setDialog(true)}>
            <UserPlus className="size-4" /> Connect
          </Button>
        )}
        {conn?.status === 'PENDING' && conn.direction === 'outgoing' && (
          <Pill tone="amber">
            <Clock className="size-3.5" /> Request sent
          </Pill>
        )}
        {conn?.status === 'PENDING' && conn.direction === 'incoming' && (
          <Button size="sm" onClick={() => navigate('/connections')}>
            <Check className="size-4" /> Respond to request
          </Button>
        )}
        {conn?.status === 'ACCEPTED' && (
          <Button
            size="sm"
            variant="dark"
            onClick={async () => {
              const r = await api<{ conversationId: string }>('/messages/conversations', { body: { userId: s.userId } })
              navigate(`/messages/${r.conversationId}`)
            }}
          >
            <MessageSquare className="size-4" /> Message
          </Button>
        )}
        <div className="ml-auto">
          <SaveButton saved={Boolean(s.saved)} loading={save.isPending} onToggle={() => save.mutate({ id: s.userId, saved: Boolean(s.saved) })} label={`Save ${s.displayName}`} />
        </div>
      </div>
      <ConnectDialog
        open={dialog}
        onClose={() => setDialog(false)}
        name={s.displayName}
        loading={connect.isPending}
        onSend={(message) => connect.mutate({ id: s.userId, message: message || undefined }, { onSuccess: () => setDialog(false) })}
      />
    </article>
  )
}

export function ReportDialog({ open, onClose, kind, targetId, messageId, name }: { open: boolean; onClose: () => void; kind: 'user' | 'property'; targetId: string; messageId?: string; name: string }) {
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const toast = useToast()
  const m = useMutation({
    mutationFn: () =>
      kind === 'user'
        ? api('/reports/users', { body: { reportedUserId: targetId, reason, details, messageId } })
        : api('/reports/properties', { body: { propertyId: targetId, reason, details } }),
    onSuccess: () => {
      toast.success('Report sent. The Rentora team will review it.')
      setReason('')
      setDetails('')
      onClose()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const reasons = options('reason').filter((o) => (kind === 'property' ? o.value !== 'FAKE_PROFILE' : o.value !== 'FAKE_LISTING'))
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === 'user' ? `Report ${name}` : 'Report this listing'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!reason} loading={m.isPending} onClick={() => m.mutate()}>
            <Flag className="size-4" /> Send report
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-soft">Reports are confidential. {kind === 'user' ? 'The person won’t be told who reported them.' : 'The owner won’t see who reported the listing.'}</p>
        <Select label="What’s wrong?" required value={reason} onChange={(e) => setReason(e.target.value)} options={reasons} placeholder="Choose a reason" />
        <Textarea label="Details (optional)" value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} placeholder="What happened? Include anything that helps us investigate." />
      </div>
    </Modal>
  )
}

export function ListingStatusPill({ status, availability }: { status: string; availability?: string }) {
  if (status !== 'APPROVED') return <Pill tone={status === 'PENDING' ? 'amber' : 'danger'}>{label('listingStatus', status)}</Pill>
  return <Pill tone={availability === 'AVAILABLE' ? 'teal' : 'neutral'}>{availability === 'AVAILABLE' ? 'Live' : label('availability', availability)}</Pill>
}
