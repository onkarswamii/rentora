import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { UserRoundPen, Users, Building2, SlidersHorizontal, MessageSquare, ShieldCheck, Heart, Bell, Inbox } from 'lucide-react'
import { api, qs } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useSeo } from '../../lib/hooks'
import { Avatar, ButtonLink, Notice, Pill, Spinner, cx } from '../../components/ui'
import { PropertyCard, StudentCard } from '../../components/domain'
import { timeAgo } from '../../lib/format'
import type { PropertyData, StudentCardData } from '../../lib/types'

export function VerificationPill({ status }: { status: string }) {
  const map: Record<string, [string, 'teal' | 'amber' | 'danger' | 'neutral']> = {
    VERIFIED: ['Verified student', 'teal'],
    PENDING: ['Verification in review', 'amber'],
    REJECTED: ['Verification not approved', 'danger'],
    NOT_SUBMITTED: ['Not verified', 'neutral'],
  }
  const [t, tone] = map[status] ?? map.NOT_SUBMITTED
  return <Pill tone={tone}>{t}</Pill>
}

export default function StudentDashboard() {
  useSeo('Dashboard')
  const { user, unreadNotifications } = useAuth()
  const [params] = useSearchParams()
  const s = user!.student!
  const counts = useQuery({ queryKey: ['dashboard'], queryFn: () => api<{ counts: Record<string, number> }>('/users/me/dashboard') })
  const matches = useQuery({ queryKey: ['roommates', 'suggested'], queryFn: () => api<{ items: StudentCardData[] }>('/roommates?pageSize=3') })
  const props = useQuery({
    queryKey: ['properties', 'recommended', s.preferredLocationId, s.budgetMax],
    queryFn: async () => {
      const targeted = await api<{ items: PropertyData[] }>(`/properties${qs({ locationId: s.preferredLocationId, maxRent: s.budgetMax ? Math.round(s.budgetMax * 1.15) : undefined, pageSize: 3 })}`)
      if (targeted.items.length) return { items: targeted.items, targeted: true }
      const any = await api<{ items: PropertyData[] }>('/properties?pageSize=3&sort=newest')
      return { items: any.items, targeted: false }
    },
  })
  const convos = useQuery({ queryKey: ['conversations'], queryFn: () => api<{ items: any[] }>('/messages/conversations') })
  const notifs = useQuery({ queryKey: ['notifications'], queryFn: () => api<{ items: any[]; unread: number }>('/notifications') })
  const c = counts.data?.counts

  const quick = [
    { to: '/profile', icon: UserRoundPen, label: 'Complete profile' },
    { to: '/roommates', icon: Users, label: 'Find roommates' },
    { to: '/properties', icon: Building2, label: 'Explore properties' },
    { to: '/profile#preferences', icon: SlidersHorizontal, label: 'Edit preferences' },
    { to: '/messages', icon: MessageSquare, label: 'Open messages' },
  ]

  return (
    <div className="container-page py-10">
      {params.get('welcome') && <Notice tone="success" className="mb-6">Your account is ready. Add your budget and lifestyle so matches can be calculated.</Notice>}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <Avatar src={s.photoUrl} name={s.displayName} size={64} />
          <div>
            <h1 className="text-2xl font-extrabold sm:text-3xl">Welcome back, {s.displayName}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <VerificationPill status={s.verificationStatus} />
              {!user!.emailVerified && <Pill tone="amber">Email not verified</Pill>}
              {s.visibility === 'HIDDEN' && <Pill>Profile hidden from discovery</Pill>}
            </div>
          </div>
        </div>
        <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <Link key={q.label} to={q.to} className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-sm font-semibold text-navy hover:border-navy/30">
              <q.icon className="size-4 text-teal-700" /> {q.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2" aria-labelledby="completion">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="completion" className="text-lg font-bold">
                Profile {s.completion.percent}% complete
              </h2>
              <p className="text-sm text-slate-soft">Complete profiles get more accurate match scores.</p>
            </div>
            <ButtonLink to="/profile" size="sm" variant={s.completion.percent === 100 ? 'secondary' : 'primary'}>
              {s.completion.percent === 100 ? 'Edit profile' : 'Complete profile'}
            </ButtonLink>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={s.completion.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completion">
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${s.completion.percent}%` }} />
          </div>
          {s.completion.missing.length > 0 && (
            <p className="mt-3 text-sm text-slate-soft">
              Still missing: <span className="text-ink">{s.completion.missing.join(', ')}</span>
            </p>
          )}
        </section>
        <section className="card p-6" aria-labelledby="verify">
          <ShieldCheck className="size-6 text-teal-700" aria-hidden />
          <h2 id="verify" className="mt-2 text-lg font-bold">
            Student verification
          </h2>
          <p className="mt-1 text-sm text-slate-soft">
            {s.verificationStatus === 'VERIFIED'
              ? 'You have a verified badge on your profile.'
              : s.verificationStatus === 'PENDING'
                ? 'Your request is with the Rentora team.'
                : s.verificationStatus === 'REJECTED'
                  ? 'Your last request wasn’t approved. You can try again.'
                  : 'Verify with your college email or student ID to earn a badge.'}
          </p>
          {s.verificationStatus !== 'VERIFIED' && s.verificationStatus !== 'PENDING' && (
            <ButtonLink to="/verification" size="sm" variant="secondary" className="mt-4">
              Get verified
            </ButtonLink>
          )}
        </section>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: 'connections', l: 'Connections', to: '/connections', icon: Users },
          { k: 'incomingRequests', l: 'Requests to answer', to: '/connections', icon: Inbox },
          { k: 'savedStudents', l: 'Saved roommates', to: '/saved?tab=students', icon: Heart },
          { k: 'savedProperties', l: 'Saved properties', to: '/saved', icon: Building2 },
        ].map((x) => (
          <Link key={x.k} to={x.to} className="card flex flex-col gap-1 p-4 hover:border-navy/25">
            <dt className="flex items-center gap-1.5 text-sm text-slate-soft">
              <x.icon className="size-4" aria-hidden /> {x.l}
            </dt>
            <dd className="text-2xl font-extrabold text-navy">{c ? c[x.k] : '–'}</dd>
          </Link>
        ))}
      </dl>

      <section className="mt-12" aria-labelledby="sugg">
        <div className="flex items-end justify-between gap-4">
          <h2 id="sugg" className="text-xl font-extrabold">
            Suggested roommates
          </h2>
          <Link to="/roommates" className="text-sm font-semibold text-teal-700 hover:underline">
            See all matches
          </Link>
        </div>
        <div className="mt-4">
          {matches.isLoading ? (
            <Spinner />
          ) : matches.data?.items.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {matches.data.items.map((m) => (
                <StudentCard key={m.userId} s={m} />
              ))}
            </div>
          ) : (
            <Notice>No other students are looking in your filters yet. As more students join, your best matches will appear here.</Notice>
          )}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="recp">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="recp" className="text-xl font-extrabold">
              Recommended properties
            </h2>
            {props.data && !props.data.targeted && props.data.items.length > 0 && <p className="text-sm text-slate-soft">Nothing matches your area and budget yet, so here are the newest listings.</p>}
          </div>
          <Link to="/properties" className="text-sm font-semibold text-teal-700 hover:underline">
            Browse properties
          </Link>
        </div>
        <div className="mt-4">
          {props.isLoading ? (
            <Spinner />
          ) : props.data?.items.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {props.data.items.map((p) => (
                <PropertyCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <Notice>No listings are live yet. We’ll show properties that fit your budget here as owners add them.</Notice>
          )}
        </div>
      </section>

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <section className="card p-6" aria-labelledby="convos">
          <div className="flex items-center justify-between">
            <h2 id="convos" className="text-lg font-bold">
              Recent conversations
            </h2>
            <Link to="/messages" className="text-sm font-semibold text-teal-700 hover:underline">
              Open messages
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {convos.data?.items.slice(0, 5).map((cv) => (
              <li key={cv.id}>
                <Link to={`/messages/${cv.id}`} className="flex items-center gap-3 py-3 hover:bg-mist/60">
                  <Avatar src={cv.other?.photoUrl} name={cv.other?.displayName ?? '?'} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-navy">{cv.other?.displayName}</span>
                    <span className="block truncate text-sm text-slate-soft">{cv.lastMessage ? `${cv.lastMessage.mine ? 'You: ' : ''}${cv.lastMessage.body}` : 'No messages yet'}</span>
                  </span>
                  {cv.unread > 0 && <span className="rounded-full bg-teal px-2 text-xs font-bold leading-5 text-white">{cv.unread}</span>}
                </Link>
              </li>
            ))}
            {convos.data && !convos.data.items.length && <li className="py-6 text-sm text-slate-soft">No conversations yet. Connect with a roommate or enquire about a property to start one.</li>}
          </ul>
        </section>
        <section className="card p-6" aria-labelledby="notes">
          <div className="flex items-center justify-between">
            <h2 id="notes" className="flex items-center gap-2 text-lg font-bold">
              <Bell className="size-4" aria-hidden /> Notifications {unreadNotifications > 0 && <Pill tone="teal">{unreadNotifications} new</Pill>}
            </h2>
            <Link to="/notifications" className="text-sm font-semibold text-teal-700 hover:underline">
              View all
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {notifs.data?.items.slice(0, 5).map((n) => (
              <li key={n.id} className="flex gap-3 py-3">
                <span className={cx('mt-2 size-2 shrink-0 rounded-full', n.readAt ? 'bg-line' : 'bg-teal')} aria-hidden />
                <span className="min-w-0">
                  {n.link ? (
                    <Link to={n.link} className="block text-sm font-semibold text-navy hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <span className="block text-sm font-semibold text-navy">{n.title}</span>
                  )}
                  <span className="text-xs text-slate-soft">{timeAgo(n.createdAt)}</span>
                </span>
              </li>
            ))}
            {notifs.data && !notifs.data.items.length && <li className="py-6 text-sm text-slate-soft">Nothing yet. Connection requests and replies will show up here.</li>}
          </ul>
        </section>
      </div>
    </div>
  )
}
