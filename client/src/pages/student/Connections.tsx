import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Users, Check, X, MessageSquare } from 'lucide-react'
import { api } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { Avatar, Button, EmptyState, ErrorState, PageHeader, Spinner, VerifiedBadge, cx } from '../../components/ui'
import { useToast } from '../../components/ui/Toast'
import { timeAgo } from '../../lib/format'

interface Person {
  userId: string
  displayName: string
  photoUrl: string | null
  course: string | null
  college: string | null
  preferredLocation: string | null
  verified: boolean
}
interface Data {
  incoming: { id: string; message: string | null; createdAt: string; person: Person }[]
  outgoing: { id: string; message: string | null; createdAt: string; person: Person }[]
  accepted: { id: string; since: string; person: Person }[]
}

function PersonRow({ p, meta, children }: { p: Person; meta?: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <Link to={`/students/${p.userId}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar src={p.photoUrl} name={p.displayName} size={48} />
        <span className="min-w-0">
          <span className="flex items-center gap-2 font-bold text-navy hover:underline">
            {p.displayName} {p.verified && <VerifiedBadge label="" className="px-1" />}
          </span>
          <span className="block truncate text-sm text-slate-soft">{[p.college, p.course, p.preferredLocation && `wants ${p.preferredLocation}`].filter(Boolean).join(', ')}</span>
          {meta && <span className="block text-sm text-ink/80">{meta}</span>}
        </span>
      </Link>
      <div className="flex gap-2">{children}</div>
    </li>
  )
}

export default function Connections() {
  useSeo('Connections')
  const [tab, setTab] = useState<'incoming' | 'outgoing' | 'accepted'>('incoming')
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['connections'], queryFn: () => api<Data>('/connections') })
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'reject' | 'cancel' | 'remove' }) =>
      action === 'remove' ? api(`/connections/${id}`, { method: 'DELETE' }) : api<{ conversationId?: string }>(`/connections/${id}/${action}`, { method: 'POST' }),
    onSuccess: (_d, v) => {
      toast.success({ accept: 'Connected. You can message each other now.', reject: 'Request declined', cancel: 'Request withdrawn', remove: 'Connection removed' }[v.action])
      qc.invalidateQueries({ queryKey: ['connections'] })
      qc.invalidateQueries({ queryKey: ['roommates'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const message = async (userId: string) => {
    try {
      const r = await api<{ conversationId: string }>('/messages/conversations', { body: { userId } })
      navigate(`/messages/${r.conversationId}`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const tabs = [
    { k: 'incoming' as const, l: 'Requests received', n: q.data?.incoming.length },
    { k: 'outgoing' as const, l: 'Requests sent', n: q.data?.outgoing.length },
    { k: 'accepted' as const, l: 'Connections', n: q.data?.accepted.length },
  ]
  const busy = (id: string) => act.isPending && act.variables?.id === id

  return (
    <div className="container-page max-w-4xl py-10">
      <PageHeader title="Connections" description="Accept a request to start messaging. Declined requests aren’t shown to the sender as rejected." />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.k}
            role="tab"
            aria-selected={tab === t.k}
            onClick={() => setTab(t.k)}
            className={cx('-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold', tab === t.k ? 'border-teal text-navy' : 'border-transparent text-slate-soft hover:text-navy')}
          >
            {t.l} {t.n ? <span className="ml-1 rounded-full bg-mist px-1.5 text-xs">{t.n}</span> : null}
          </button>
        ))}
      </div>
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="card px-5" role="tabpanel">
          {tab === 'incoming' &&
            (q.data!.incoming.length ? (
              <ul className="divide-y divide-line">
                {q.data!.incoming.map((r) => (
                  <PersonRow key={r.id} p={r.person} meta={r.message ? `“${r.message}”, ${timeAgo(r.createdAt)}` : `Sent ${timeAgo(r.createdAt)}`}>
                    <Button size="sm" loading={busy(r.id) && act.variables?.action === 'accept'} onClick={() => act.mutate({ id: r.id, action: 'accept' })}>
                      <Check className="size-4" /> Accept
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busy(r.id)} onClick={() => act.mutate({ id: r.id, action: 'reject' })}>
                      <X className="size-4" /> Decline
                    </Button>
                  </PersonRow>
                ))}
              </ul>
            ) : (
              <div className="py-8"><EmptyState icon={<Users className="size-5" />} title="No requests right now" body="When someone wants to connect, you’ll see it here and get a notification." /></div>
            ))}
          {tab === 'outgoing' &&
            (q.data!.outgoing.length ? (
              <ul className="divide-y divide-line">
                {q.data!.outgoing.map((r) => (
                  <PersonRow key={r.id} p={r.person} meta={`Sent ${timeAgo(r.createdAt)}`}>
                    <Button size="sm" variant="secondary" loading={busy(r.id)} onClick={() => act.mutate({ id: r.id, action: 'cancel' })}>
                      Withdraw
                    </Button>
                  </PersonRow>
                ))}
              </ul>
            ) : (
              <div className="py-8"><EmptyState icon={<Users className="size-5" />} title="No pending requests" body={<>Find people on the <Link to="/roommates" className="underline">roommates page</Link> and tap Connect.</>} /></div>
            ))}
          {tab === 'accepted' &&
            (q.data!.accepted.length ? (
              <ul className="divide-y divide-line">
                {q.data!.accepted.map((r) => (
                  <PersonRow key={r.id} p={r.person} meta={`Connected ${timeAgo(r.since)}`}>
                    <Button size="sm" variant="dark" onClick={() => message(r.person.userId)}>
                      <MessageSquare className="size-4" /> Message
                    </Button>
                    <Button size="sm" variant="ghost" loading={busy(r.id)} onClick={() => confirm(`Remove ${r.person.displayName} from your connections? You won’t be able to message each other.`) && act.mutate({ id: r.id, action: 'remove' })}>
                      Remove
                    </Button>
                  </PersonRow>
                ))}
              </ul>
            ) : (
              <div className="py-8"><EmptyState icon={<Users className="size-5" />} title="No connections yet" body="Accepted requests show up here." /></div>
            ))}
        </div>
      )}
    </div>
  )
}
