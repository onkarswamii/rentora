import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, MessageSquare } from 'lucide-react'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useSeo, useAppConfig } from '../../lib/hooks'
import { Avatar, ButtonLink, ErrorState, Notice, PageHeader, Spinner, VerifiedBadge } from '../../components/ui'
import { timeAgo } from '../../lib/format'

export default function OwnerDashboard() {
  useSeo('Owner dashboard')
  const { user } = useAuth()
  const [params] = useSearchParams()
  const config = useAppConfig()
  const q = useQuery({ queryKey: ['owner-dashboard'], queryFn: () => api<{ stats: Record<string, number>; recentEnquiries: any[] }>('/owners/dashboard') })
  const s = q.data?.stats
  const tiles = s
    ? [
        ['Total listings', s.total],
        ['Live and available', s.active],
        ['Waiting for review', s.pending],
        ['Rented', s.rented],
        ['Paused', s.unavailable],
        ['Enquiries received', s.enquiries],
        ['Listing views', s.views],
      ]
    : []
  return (
    <div className="container-page py-10">
      {params.get('welcome') && <Notice tone="success" className="mb-6">Your owner account is ready. Add your first property to start receiving enquiries from students.</Notice>}
      <PageHeader
        title={`Hello, ${user!.owner?.displayName ?? user!.fullName}`}
        description={config.data?.listingModeration ? 'New and edited listings are reviewed by the Rentora team before students can see them.' : undefined}
        actions={
          <ButtonLink to="/owner/properties/new">
            <Plus className="size-4" /> Add a property
          </ButtonLink>
        }
      />
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {tiles.map(([k, v]) => (
              <div key={k} className="card p-4">
                <dt className="text-sm text-slate-soft">{k}</dt>
                <dd className="mt-1 text-2xl font-extrabold text-navy">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <section className="card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Recent enquiries</h2>
                <Link to="/messages" className="text-sm font-semibold text-teal-700 hover:underline">
                  All messages
                </Link>
              </div>
              {q.data!.recentEnquiries.length ? (
                <ul className="mt-3 divide-y divide-line">
                  {q.data!.recentEnquiries.map((e) => (
                    <li key={e.id}>
                      <Link to={`/messages/${e.conversationId}`} className="flex gap-3 py-3 hover:bg-mist/60">
                        <Avatar src={e.student.photoUrl} name={e.student.displayName} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-bold text-navy">
                            {e.student.displayName} {e.student.verified && <VerifiedBadge label="" className="px-1" />}
                            <span className="font-normal text-slate-soft">{timeAgo(e.createdAt)}</span>
                          </span>
                          <span className="block truncate text-xs text-teal-800">{e.property.title}</span>
                          <span className="block truncate text-sm text-slate-soft">{e.message}</span>
                        </span>
                        <MessageSquare className="size-4 shrink-0 self-center text-slate-soft" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-soft">No enquiries yet. Once your listing is live, students can contact you here.</p>
              )}
            </section>
            <section className="card p-6">
              <h2 className="text-lg font-bold">Quick links</h2>
              <ul className="mt-3 space-y-2 text-[15px]">
                <li><Link className="font-semibold text-teal-700 hover:underline" to="/owner/properties">Manage my properties</Link></li>
                <li><Link className="font-semibold text-teal-700 hover:underline" to="/owner/properties/new">Add a new property</Link></li>
                <li><Link className="font-semibold text-teal-700 hover:underline" to="/owner/profile">Edit owner profile</Link></li>
                <li><Link className="font-semibold text-teal-700 hover:underline" to="/pricing">Plans (payments not active yet)</Link></li>
              </ul>
              {user!.owner?.verificationStatus !== 'VERIFIED' && (
                <p className="mt-4 border-t border-line pt-4 text-sm text-slate-soft">
                  Want a verified owner badge? <Link to="/contact" className="underline">Contact the team</Link> and we’ll arrange a check.
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
