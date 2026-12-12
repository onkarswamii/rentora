import { useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { LayoutDashboard, Users, Building2, ShieldCheck, Flag, Inbox, History, Search, ExternalLink } from 'lucide-react'
import { api, qs, BASE } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { Button, ErrorState, Modal, Notice, Pagination, Pill, Spinner, Textarea, cx } from '../../components/ui'
import { ListingStatusPill } from '../../components/domain'
import { useToast } from '../../components/ui/Toast'
import { date, inr, label, timeAgo } from '../../lib/format'

const nav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/listings', label: 'Listings', icon: Building2 },
  { to: '/admin/verifications', label: 'Verifications', icon: ShieldCheck },
  { to: '/admin/reports', label: 'Reports', icon: Flag },
  { to: '/admin/contact', label: 'Contact inbox', icon: Inbox },
  { to: '/admin/audit', label: 'Audit log', icon: History },
]

export function AdminLayout() {
  useSeo('Admin')
  return (
    <div className="container-page grid gap-6 py-8 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:self-start">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-navy text-white' : 'text-ink hover:bg-white')}>
            <n.icon className="size-4" /> {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}

function H({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {children}
    </div>
  )
}

/** Shared "reason" prompt for moderation actions. */
function ReasonDialog({ open, title, confirm, required, onClose, onSubmit, loading, tone = 'danger' }: { open: boolean; title: string; confirm: string; required: boolean; onClose: () => void; onSubmit: (r: string) => void; loading: boolean; tone?: 'danger' | 'primary' }) {
  const [r, setR] = useState('')
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} loading={loading} disabled={required && r.trim().length < 3} onClick={() => onSubmit(r.trim())}>
            {confirm}
          </Button>
        </>
      }
    >
      <Textarea label={required ? 'Reason (shared with the user)' : 'Note (optional)'} value={r} onChange={(e) => setR(e.target.value)} maxLength={500} />
    </Modal>
  )
}

function useAdminAction(invalidate: string[]) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown; ok: string }) => api(path, { method: 'POST', body: body ?? {} }),
    onSuccess: (_d, v) => {
      toast.success(v.ok)
      invalidate.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      qc.invalidateQueries({ queryKey: ['admin-stats'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function AdminOverview() {
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: () => api<any>('/admin/stats') })
  if (q.isLoading) return <Spinner />
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  const s = q.data.stats
  const tiles: [string, number, string][] = [
    ['Students', s.students, '/admin/users?role=STUDENT'],
    ['Property owners', s.owners, '/admin/users?role=OWNER'],
    ['Listings', s.listings, '/admin/listings'],
    ['Listings to review', s.pendingListings, '/admin/listings?status=PENDING'],
    ['Verified students', s.verifiedStudents, '/admin/users?role=STUDENT'],
    ['Verifications to review', s.pendingVerifications, '/admin/verifications'],
    ['Open reports', s.openReports, '/admin/reports'],
    ['Unanswered contact messages', s.unresolvedContact, '/admin/contact'],
  ]
  return (
    <>
      <H title="Platform overview" />
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([k, v, to]) => (
          <Link key={k} to={to} className="card p-4 hover:border-navy/30">
            <dt className="text-sm text-slate-soft">{k}</dt>
            <dd className={cx('mt-1 text-2xl font-extrabold', /review|Open|Unanswered/.test(k) && v > 0 ? 'text-[#8a5c06]' : 'text-navy')}>{v}</dd>
          </Link>
        ))}
      </dl>
      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-bold">Recent registrations</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {q.data.recentRegistrations.map((u: any) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link to={`/admin/users/${u.id}`} className="min-w-0 hover:underline">
                  <span className="block truncate font-semibold text-navy">{u.fullName}</span>
                  <span className="block truncate text-slate-soft">{u.email}</span>
                </Link>
                <span className="shrink-0 text-right">
                  <Pill>{u.role.toLowerCase()}</Pill>
                  <span className="block text-xs text-slate-soft">{timeAgo(u.createdAt)}</span>
                </span>
              </li>
            ))}
            {!q.data.recentRegistrations.length && <li className="py-4 text-slate-soft">No registrations yet.</li>}
          </ul>
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Recent admin activity</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {q.data.recentActions.map((a: any) => (
              <li key={a.id} className="py-2.5">
                <span className="font-semibold text-navy">{a.action.replaceAll('_', ' ').toLowerCase()}</span> <span className="text-slate-soft">by {a.admin}, {timeAgo(a.createdAt)}</span>
                {a.reason && <span className="block text-slate-soft">{a.reason}</span>}
              </li>
            ))}
            {!q.data.recentActions.length && <li className="py-4 text-slate-soft">No actions yet.</li>}
          </ul>
        </section>
      </div>
    </>
  )
}

export function AdminUsers() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const f = { q: params.get('q') ?? '', role: params.get('role') ?? '', status: params.get('status') ?? '', page: Number(params.get('page') ?? 1) }
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    if (k !== 'page') p.delete('page')
    setParams(p, { replace: true })
  }
  const q = useQuery({ queryKey: ['admin-users', params.toString()], queryFn: () => api<any>(`/admin/users${qs(f)}`), placeholderData: keepPreviousData })
  return (
    <>
      <H title="Users" />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            set('q', text.trim())
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-soft" />
          <input className="field pl-9" placeholder="Search name, email or phone, then press Enter" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search users" />
        </form>
        <select className="field sm:w-40" value={f.role} onChange={(e) => set('role', e.target.value)} aria-label="Role">
          <option value="">All roles</option>
          <option value="STUDENT">Students</option>
          <option value="OWNER">Owners</option>
          <option value="ADMIN">Admins</option>
        </select>
        <select className="field sm:w-40" value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DEACTIVATED">Deleted</option>
        </select>
      </div>
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line text-slate-soft">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Verification</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                  <th className="px-4 py-3 font-semibold">Reports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {q.data.items.map((u: any) => (
                  <tr key={u.id} className="hover:bg-mist/60">
                    <td className="px-4 py-3">
                      <Link to={`/admin/users/${u.id}`} className="font-semibold text-navy hover:underline">
                        {u.fullName}
                      </Link>
                      <span className="block text-slate-soft">{u.email}</span>
                    </td>
                    <td className="px-4 py-3">{u.role.toLowerCase()}</td>
                    <td className="px-4 py-3">
                      <Pill tone={u.status === 'ACTIVE' ? 'teal' : u.status === 'SUSPENDED' ? 'danger' : 'neutral'}>{u.status.toLowerCase()}</Pill>
                    </td>
                    <td className="px-4 py-3 text-slate-soft">{(u.studentProfile ?? u.ownerProfile)?.verificationStatus?.replace('_', ' ').toLowerCase() ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-soft">{date(u.createdAt)}</td>
                    <td className="px-4 py-3">{u._count.reportsAgainst || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!q.data.items.length && <p className="p-6 text-center text-slate-soft">No users match.</p>}
          </div>
          <Pagination page={f.page} totalPages={q.data.totalPages} onChange={(p) => set('page', String(p))} />
        </>
      )}
    </>
  )
}

export function AdminUserDetail() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['admin-user', id], queryFn: () => api<any>(`/admin/users/${id}`) })
  const act = useAdminAction(['admin-user', 'admin-users'])
  const [dialog, setDialog] = useState<'suspend' | 'reactivate' | null>(null)
  if (q.isLoading) return <Spinner />
  if (q.error) return <ErrorState error={q.error} />
  const u = q.data.user
  const sp = u.studentProfile
  return (
    <>
      <H title={u.fullName}>
        <div className="flex gap-2">
          {u.role === 'STUDENT' && (
            <Link to={`/students/${u.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-line bg-white px-4 text-sm font-semibold text-navy">
              <ExternalLink className="size-4" /> Public profile
            </Link>
          )}
          {u.role === 'OWNER' && (
            <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ path: `/admin/owners/${u.id}/verification`, body: { verified: u.ownerProfile?.verificationStatus !== 'VERIFIED' }, ok: 'Owner verification updated' })}>
              {u.ownerProfile?.verificationStatus === 'VERIFIED' ? 'Remove owner badge' : 'Mark owner verified'}
            </Button>
          )}
          {u.role !== 'ADMIN' && u.status === 'ACTIVE' && (
            <Button variant="danger" onClick={() => setDialog('suspend')}>
              Suspend
            </Button>
          )}
          {u.status === 'SUSPENDED' && <Button onClick={() => setDialog('reactivate')}>Reactivate</Button>}
        </div>
      </H>
      {u.status !== 'ACTIVE' && <Notice tone="danger" className="mb-4">Account is {u.status.toLowerCase()}{u.statusReason ? `: ${u.statusReason}` : ''}.</Notice>}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-bold">Account</h2>
          <dl className="mt-3 grid grid-cols-[140px_1fr] gap-y-2 text-sm">
            <dt className="text-slate-soft">Email</dt>
            <dd className="break-all">{u.email} {u.emailVerifiedAt ? '(verified)' : '(not verified)'}</dd>
            <dt className="text-slate-soft">Phone</dt>
            <dd>{u.phone ?? '—'}</dd>
            <dt className="text-slate-soft">Role</dt>
            <dd>{u.role.toLowerCase()}</dd>
            <dt className="text-slate-soft">Joined</dt>
            <dd>{date(u.createdAt)}</dd>
            <dt className="text-slate-soft">Last login</dt>
            <dd>{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</dd>
            {sp && (
              <>
                <dt className="text-slate-soft">College</dt>
                <dd>{sp.college?.name ?? sp.collegeOther ?? '—'}</dd>
                <dt className="text-slate-soft">Course</dt>
                <dd>{sp.course ?? '—'}</dd>
                <dt className="text-slate-soft">Verification</dt>
                <dd>{sp.verificationStatus.toLowerCase().replace('_', ' ')}</dd>
                <dt className="text-slate-soft">Visibility</dt>
                <dd>{label('visibility', sp.visibility)}</dd>
              </>
            )}
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Reports against this user</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {u.reportsAgainst.map((r: any) => (
              <li key={r.id} className="py-2">
                <span className="font-semibold">{label('reason', r.reason)}</span> <Pill>{r.status.toLowerCase()}</Pill>
                <span className="block text-slate-soft">{r.details ?? 'No details'}, {timeAgo(r.createdAt)}</span>
              </li>
            ))}
            {!u.reportsAgainst.length && <li className="py-2 text-slate-soft">None.</li>}
          </ul>
        </section>
        {u.properties.length > 0 && (
          <section className="card p-5">
            <h2 className="font-bold">Listings</h2>
            <ul className="mt-3 divide-y divide-line text-sm">
              {u.properties.map((p: any) => (
                <li key={p.id} className="flex items-center justify-between py-2">
                  <Link to={`/properties/${p.id}`} className="hover:underline">{p.title}</Link>
                  <ListingStatusPill status={p.status} availability={p.availability} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card p-5">
          <h2 className="font-bold">Admin history</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {q.data.actions.map((a: any) => (
              <li key={a.id} className="py-2">
                {a.action.replaceAll('_', ' ').toLowerCase()} by {a.admin.fullName}, {timeAgo(a.createdAt)}
                {a.reason && <span className="block text-slate-soft">{a.reason}</span>}
              </li>
            ))}
            {!q.data.actions.length && <li className="py-2 text-slate-soft">No actions yet.</li>}
          </ul>
        </section>
      </div>
      <ReasonDialog
        open={dialog === 'suspend'}
        title={`Suspend ${u.fullName}?`}
        confirm="Suspend account"
        required
        loading={act.isPending}
        onClose={() => setDialog(null)}
        onSubmit={(reason) => act.mutate({ path: `/admin/users/${u.id}/suspend`, body: { reason }, ok: 'Account suspended and signed out' }, { onSuccess: () => setDialog(null) })}
      />
      <ReasonDialog
        open={dialog === 'reactivate'}
        title={`Reactivate ${u.fullName}?`}
        confirm="Reactivate"
        required={false}
        tone="primary"
        loading={act.isPending}
        onClose={() => setDialog(null)}
        onSubmit={(reason) => act.mutate({ path: `/admin/users/${u.id}/reactivate`, body: { reason }, ok: 'Account reactivated' }, { onSuccess: () => setDialog(null) })}
      />
    </>
  )
}

export function AdminListings() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'PENDING'
  const page = Number(params.get('page') ?? 1)
  const q = useQuery({ queryKey: ['admin-listings', status, page], queryFn: () => api<any>(`/admin/properties${qs({ status: status === 'ALL' ? '' : status, page })}`), placeholderData: keepPreviousData })
  const act = useAdminAction(['admin-listings'])
  const [dialog, setDialog] = useState<{ id: string; kind: 'reject' | 'remove' } | null>(null)
  return (
    <>
      <H title="Listings">
        <div className="flex gap-1 rounded-full bg-white p-1">
          {['PENDING', 'APPROVED', 'REJECTED', 'REMOVED', 'ALL'].map((s) => (
            <button key={s} onClick={() => setParams({ status: s }, { replace: true })} className={cx('rounded-full px-3 py-1 text-sm font-semibold', status === s ? 'bg-navy text-white' : 'text-ink')}>
              {s === 'ALL' ? 'All' : label('listingStatus', s)}
            </button>
          ))}
        </div>
      </H>
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : !q.data.items.length ? (
        <Notice>No listings in this state.</Notice>
      ) : (
        <ul className="space-y-4">
          {q.data.items.map((p: any) => (
            <li key={p.id} className="card flex flex-col gap-4 p-4 md:flex-row">
              <div className="flex shrink-0 gap-1 overflow-x-auto md:w-64 md:flex-wrap">
                {p.images.slice(0, 4).map((i: any) => (
                  <a key={i.id} href={i.url} target="_blank" rel="noreferrer">
                    <img src={i.url} alt="" className="h-20 w-28 rounded-lg object-cover md:h-[60px] md:w-[124px]" loading="lazy" />
                  </a>
                ))}
                {!p.images.length && <p className="text-sm text-danger">No photos</p>}
              </div>
              <div className="min-w-0 flex-1 space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <ListingStatusPill status={p.status} availability={p.availability} />
                  {p.reportCount > 0 && <Pill tone="danger">{p.reportCount} report(s)</Pill>}
                </div>
                <Link to={`/properties/${p.id}`} className="block text-base font-bold text-navy hover:underline">
                  {p.title}
                </Link>
                <p>
                  {inr(p.rent)}/month, deposit {inr(p.deposit)}. {label('propertyType', p.propertyType)}, {p.bedrooms} BR, {label('furnishing', p.furnishing)}
                </p>
                <p className="text-slate-soft">
                  {p.address}, {p.location.name}. Owner: {p.owner?.displayName} ({p.ownerEmail}). Submitted {timeAgo(p.createdAt)}
                </p>
                {p.moderationNote && <p className="text-slate-soft">Last note: {p.moderationNote}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 md:flex-col">
                {p.status !== 'APPROVED' && p.status !== 'REMOVED' && (
                  <Button size="sm" loading={act.isPending && act.variables?.path.includes(p.id)} onClick={() => act.mutate({ path: `/admin/properties/${p.id}/approve`, ok: 'Listing approved' })}>
                    Approve
                  </Button>
                )}
                {p.status === 'PENDING' && (
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ id: p.id, kind: 'reject' })}>
                    Reject
                  </Button>
                )}
                {p.status !== 'REMOVED' && (
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDialog({ id: p.id, kind: 'remove' })}>
                    Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {q.data && <Pagination page={page} totalPages={q.data.totalPages} onChange={(pg) => setParams({ status, page: String(pg) }, { replace: true })} />}
      <ReasonDialog
        open={Boolean(dialog)}
        title={dialog?.kind === 'reject' ? 'Reject listing' : 'Remove listing'}
        confirm={dialog?.kind === 'reject' ? 'Reject' : 'Remove'}
        required
        loading={act.isPending}
        onClose={() => setDialog(null)}
        onSubmit={(reason) => dialog && act.mutate({ path: `/admin/properties/${dialog.id}/${dialog.kind}`, body: { reason }, ok: dialog.kind === 'reject' ? 'Listing rejected' : 'Listing removed' }, { onSuccess: () => setDialog(null) })}
      />
    </>
  )
}

function DocumentButton({ id }: { id: string }) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const open = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${BASE}/admin/verifications/${id}/document`, { credentials: 'include' })
      if (!res.ok) throw new Error('Could not open document')
      if (res.headers.get('content-type')?.includes('application/json')) {
        const { url } = await res.json()
        window.open(url, '_blank', 'noopener')
      } else {
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        window.open(url, '_blank', 'noopener')
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  return (
    <Button size="sm" variant="secondary" loading={loading} onClick={open}>
      View document
    </Button>
  )
}

export function AdminVerifications() {
  const [status, setStatus] = useState('PENDING')
  const q = useQuery({ queryKey: ['admin-verifications', status], queryFn: () => api<any>(`/admin/verifications?status=${status}`) })
  const act = useAdminAction(['admin-verifications'])
  const [reject, setReject] = useState<string | null>(null)
  return (
    <>
      <H title="Student verification">
        <div className="flex gap-1 rounded-full bg-white p-1">
          {['PENDING', 'APPROVED', 'REJECTED'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cx('rounded-full px-3 py-1 text-sm font-semibold', status === s ? 'bg-navy text-white' : 'text-ink')}>
              {s === 'PENDING' ? 'To review' : s.toLowerCase()}
            </button>
          ))}
        </div>
      </H>
      <Notice className="mb-4">Documents are private. Opening one is recorded in the audit log.</Notice>
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.items.length ? (
        <Notice>Nothing here.</Notice>
      ) : (
        <ul className="card divide-y divide-line">
          {q.data.items.map((r: any) => (
            <li key={r.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 text-sm">
                <Link to={`/admin/users/${r.user.id}`} className="font-bold text-navy hover:underline">
                  {r.user.fullName}
                </Link>{' '}
                <span className="text-slate-soft">{r.user.email}</span>
                <p>
                  {r.user.studentProfile?.college?.name ?? r.user.studentProfile?.collegeOther ?? 'No college'}, {r.user.studentProfile?.course ?? ''}
                </p>
                <p className="text-slate-soft">
                  {r.method === 'STUDENT_ID' ? 'Student ID upload' : `College email: ${r.collegeEmail}`}
                  {r.studentIdNumber && `. ID number ${r.studentIdNumber}`}. Submitted {timeAgo(r.createdAt)}
                </p>
                {r.notes && <p className="text-slate-soft">Note: {r.notes}</p>}
                {r.reviewNote && <p className="text-slate-soft">Review note: {r.reviewNote} ({r.reviewer?.fullName})</p>}
              </div>
              <div className="flex gap-2">
                {r.hasDocument && <DocumentButton id={r.id} />}
                {r.status === 'PENDING' && (
                  <>
                    <Button size="sm" loading={act.isPending} onClick={() => act.mutate({ path: `/admin/verifications/${r.id}/approve`, ok: 'Student verified' })}>
                      Approve
                    </Button>
                    <Button size="sm" variant="ghost" className="text-danger" onClick={() => setReject(r.id)}>
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ReasonDialog open={Boolean(reject)} title="Reject verification" confirm="Reject" required loading={act.isPending} onClose={() => setReject(null)} onSubmit={(reason) => reject && act.mutate({ path: `/admin/verifications/${reject}/reject`, body: { reason }, ok: 'Request rejected' }, { onSuccess: () => setReject(null) })} />
    </>
  )
}

export function AdminReports() {
  const [type, setType] = useState<'user' | 'property'>('user')
  const [status, setStatus] = useState('OPEN')
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['admin-reports', type, status], queryFn: () => api<any>(`/admin/reports${qs({ type, status })}`) })
  const [edit, setEdit] = useState<{ id: string; status: string } | null>(null)
  const [note, setNote] = useState('')
  const update = useMutation({
    mutationFn: () => api(`/admin/reports/${type}/${edit!.id}`, { method: 'PATCH', body: { status: edit!.status, resolutionNote: note } }),
    onSuccess: () => {
      toast.success('Report updated')
      setEdit(null)
      setNote('')
      qc.invalidateQueries({ queryKey: ['admin-reports'] })
      qc.invalidateQueries({ queryKey: ['admin-stats'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <>
      <H title="Reports">
        <div className="flex flex-wrap gap-2">
          <select className="field w-auto py-1.5" value={type} onChange={(e) => setType(e.target.value as any)} aria-label="Report type">
            <option value="user">Reported users and messages</option>
            <option value="property">Reported listings</option>
          </select>
          <select className="field w-auto py-1.5" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="OPEN">Open</option>
            <option value="INVESTIGATING">Investigating</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
        </div>
      </H>
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.items.length ? (
        <Notice>No reports here.</Notice>
      ) : (
        <ul className="card divide-y divide-line">
          {q.data.items.map((r: any) => (
            <li key={r.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-start">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-bold text-navy">{label('reason', r.reason)}</p>
                {type === 'user' ? (
                  <p>
                    Against <Link className="font-semibold underline" to={`/admin/users/${r.reportedUser.id}`}>{r.reportedUser.fullName}</Link> ({r.reportedUser.role.toLowerCase()}, {r.reportedUser.status.toLowerCase()})
                  </p>
                ) : (
                  <p>
                    Listing <Link className="font-semibold underline" to={`/properties/${r.property.id}`}>{r.property.title}</Link> ({label('listingStatus', r.property.status)})
                  </p>
                )}
                {r.message && <blockquote className="mt-1 border-l-2 border-line pl-3 text-ink/80">“{r.message.body}”</blockquote>}
                {r.details && <p className="mt-1 text-ink/80">{r.details}</p>}
                <p className="text-slate-soft">
                  Reported by {r.reporter.fullName}, {timeAgo(r.createdAt)}
                  {r.handledBy && `. Handled by ${r.handledBy.fullName}`}
                </p>
                {r.resolutionNote && <p className="text-slate-soft">Outcome: {r.resolutionNote}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {r.status === 'OPEN' && (
                  <Button size="sm" variant="secondary" onClick={() => { setEdit({ id: r.id, status: 'INVESTIGATING' }); setNote('') }}>
                    Investigate
                  </Button>
                )}
                {(r.status === 'OPEN' || r.status === 'INVESTIGATING') && (
                  <>
                    <Button size="sm" onClick={() => setEdit({ id: r.id, status: 'RESOLVED' })}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEdit({ id: r.id, status: 'DISMISSED' })}>
                      Dismiss
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title={`Mark report as ${edit?.status.toLowerCase()}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button loading={update.isPending} disabled={edit?.status !== 'INVESTIGATING' && note.trim().length < 3} onClick={() => update.mutate()}>
              Save
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-soft">To act on the account or listing, open it from the report and suspend or remove it there. Then record the outcome here.</p>
        <Textarea label={edit?.status === 'INVESTIGATING' ? 'Note (optional)' : 'Outcome note'} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Modal>
    </>
  )
}

export function AdminContact() {
  const [resolved, setResolved] = useState('false')
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin-contact', resolved], queryFn: () => api<any>(`/admin/contact?resolved=${resolved}`) })
  const toggle = useMutation({ mutationFn: ({ id, v }: { id: string; v: boolean }) => api(`/admin/contact/${id}`, { method: 'PATCH', body: { resolved: v } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-contact'] }) })
  return (
    <>
      <H title="Contact inbox">
        <select className="field w-auto py-1.5" value={resolved} onChange={(e) => setResolved(e.target.value)} aria-label="Filter">
          <option value="false">Needs a reply</option>
          <option value="true">Done</option>
        </select>
      </H>
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.items.length ? (
        <Notice>No messages.</Notice>
      ) : (
        <ul className="card divide-y divide-line">
          {q.data.items.map((m: any) => (
            <li key={m.id} className="flex flex-col gap-2 p-4 text-sm md:flex-row">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-navy">
                  {m.subject} <Pill>{m.category.toLowerCase()}</Pill>
                </p>
                <p className="text-slate-soft">
                  {m.name}, <a className="underline" href={`mailto:${m.email}`}>{m.email}</a>, {timeAgo(m.createdAt)}
                </p>
                <p className="mt-1 whitespace-pre-line">{m.message}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => toggle.mutate({ id: m.id, v: !m.resolved })}>
                {m.resolved ? 'Reopen' : 'Mark done'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function AdminAudit() {
  const [page, setPage] = useState(1)
  const q = useQuery({ queryKey: ['admin-audit', page], queryFn: () => api<any>(`/admin/actions?page=${page}`), placeholderData: keepPreviousData })
  return (
    <>
      <H title="Audit log" />
      {q.isLoading ? (
        <Spinner />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-slate-soft">
                <tr>
                  <th className="px-4 py-3 font-semibold">When</th>
                  <th className="px-4 py-3 font-semibold">Admin</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {q.data?.items.map((a: any) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-soft">{date(a.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                    <td className="px-4 py-2.5">{a.admin.fullName}</td>
                    <td className="px-4 py-2.5 font-semibold">{a.action.replaceAll('_', ' ').toLowerCase()}</td>
                    <td className="px-4 py-2.5 text-slate-soft">
                      {a.targetType === 'USER' ? <Link className="underline" to={`/admin/users/${a.targetId}`}>user</Link> : a.targetType === 'PROPERTY' ? <Link className="underline" to={`/properties/${a.targetId}`}>listing</Link> : a.targetType.toLowerCase().replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-slate-soft">{a.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!q.data?.items.length && <p className="p-6 text-center text-slate-soft">No actions recorded yet.</p>}
          </div>
          {q.data && <Pagination page={page} totalPages={q.data.totalPages} onChange={setPage} />}
        </>
      )}
    </>
  )
}
