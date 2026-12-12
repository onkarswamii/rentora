import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Eye, MessageSquare, ImageOff } from 'lucide-react'
import { api } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { Button, ButtonLink, EmptyState, ErrorState, Modal, Notice, PageHeader, Spinner } from '../../components/ui'
import { ListingStatusPill } from '../../components/domain'
import { useToast } from '../../components/ui/Toast'
import { inr, label, date, timeAgo } from '../../lib/format'
import type { PropertyData } from '../../lib/types'

function Enquiries({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['enquiries', id], queryFn: () => api<{ items: any[] }>(`/properties/${id}/enquiries`) })
  if (q.isLoading) return <Spinner />
  if (!q.data?.items.length) return <p className="text-sm text-slate-soft">No enquiries for this listing yet.</p>
  return (
    <ul className="divide-y divide-line">
      {q.data.items.map((e) => (
        <li key={e.id} className="py-3">
          <Link to={`/messages/${e.conversationId}`} className="block hover:underline">
            <span className="font-semibold text-navy">{e.student.displayName}</span>
            {e.student.college && <span className="text-sm text-slate-soft">, {e.student.college}</span>}
            <span className="ml-2 text-xs text-slate-soft">{timeAgo(e.createdAt)}</span>
            <span className="block truncate text-sm text-ink/80">{e.message}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function OwnerProperties() {
  useSeo('My properties')
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['my-properties'], queryFn: () => api<{ items: PropertyData[] }>('/properties/mine') })
  const [del, setDel] = useState<PropertyData | null>(null)
  const [enq, setEnq] = useState<PropertyData | null>(null)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['my-properties'] })
    qc.invalidateQueries({ queryKey: ['owner-dashboard'] })
  }
  const avail = useMutation({
    mutationFn: ({ id, availability }: { id: string; availability: string }) => api(`/properties/${id}/availability`, { method: 'PATCH', body: { availability } }),
    onSuccess: (_d, v) => {
      toast.success(`Marked as ${label('availability', v.availability).toLowerCase()}`)
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api(`/properties/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Listing deleted')
      setDel(null)
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="container-page py-10">
      <PageHeader
        title="My properties"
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
      ) : !q.data!.items.length ? (
        <EmptyState title="No listings yet" body="Add photos, rent and the details students ask about most. It takes about five minutes." action={<ButtonLink to="/owner/properties/new">Add your first property</ButtonLink>} />
      ) : (
        <ul className="space-y-4">
          {q.data!.items.map((p) => (
            <li key={p.id} className="card flex flex-col gap-4 p-4 sm:flex-row">
              <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl bg-mist sm:w-48">
                {p.images[0] ? <img src={p.images[0].url} alt="" className="size-full object-cover" loading="lazy" /> : <div className="grid size-full place-items-center text-slate-soft"><ImageOff className="size-5" /></div>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ListingStatusPill status={p.status} availability={p.availability} />
                  <span className="text-sm text-slate-soft">
                    {label('propertyType', p.propertyType)}, {p.location.name}. Posted {date(p.createdAt)}
                  </span>
                </div>
                <h2 className="text-lg font-bold">{p.title}</h2>
                <p className="text-sm text-ink">
                  <strong>{inr(p.rent)}</strong>/month, {p.availableRooms} room(s) available
                </p>
                {p.status === 'REJECTED' && p.moderationNote && <Notice tone="danger">Needs changes: {p.moderationNote}. Edit and resubmit.</Notice>}
                {p.status === 'PENDING' && <p className="text-sm text-[#8a5c06]">Waiting for review by the Rentora team.</p>}
                {p.images.length === 0 && <p className="text-sm text-danger">Add at least one photo; listings without photos are rarely approved.</p>}
                <p className="text-sm text-slate-soft">
                  {p.viewCount ?? 0} views, {p.enquiryCount ?? 0} enquiries, saved {p.saveCount ?? 0} times
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                  <ButtonLink to={`/owner/properties/${p.id}/edit`} variant="secondary" size="sm">
                    <Pencil className="size-4" /> Edit
                  </ButtonLink>
                  <ButtonLink to={`/properties/${p.id}`} variant="ghost" size="sm">
                    <Eye className="size-4" /> View
                  </ButtonLink>
                  <Button variant="ghost" size="sm" onClick={() => setEnq(p)}>
                    <MessageSquare className="size-4" /> Enquiries ({p.enquiryCount ?? 0})
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-sm text-slate-soft">
                    Availability
                    <select className="field w-auto py-1.5" value={p.availability} disabled={avail.isPending} onChange={(e) => avail.mutate({ id: p.id, availability: e.target.value })}>
                      <option value="AVAILABLE">Available</option>
                      <option value="UNAVAILABLE">Paused (unavailable)</option>
                      <option value="RENTED">Rented</option>
                    </select>
                  </label>
                  <Button variant="ghost" size="sm" className="text-danger" onClick={() => setDel(p)} aria-label={`Delete ${p.title}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={Boolean(del)}
        onClose={() => setDel(null)}
        title="Delete this listing?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDel(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => del && remove.mutate(del.id)}>
              Delete listing
            </Button>
          </>
        }
      >
        <p className="text-sm">“{del?.title}” and its photos will be permanently deleted. If you just want to stop enquiries, mark it as paused or rented instead.</p>
      </Modal>
      <Modal open={Boolean(enq)} onClose={() => setEnq(null)} title={`Enquiries: ${enq?.title ?? ''}`}>
        {enq && <Enquiries id={enq.id} />}
      </Modal>
    </div>
  )
}
