import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, MapPin, BedDouble, Bath, Sofa, CalendarDays, Users, Check, Flag, MessageSquare, ImageOff, ShieldAlert } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useSeo } from '../lib/hooks'
import { Avatar, Button, ButtonLink, ErrorState, Notice, Pill, Spinner, Textarea, VerifiedBadge } from '../components/ui'
import { ListingStatusPill, ReportDialog, SaveButton, useSaveProperty } from '../components/domain'
import { date, inr, label } from '../lib/format'
import { useToast } from '../components/ui/Toast'
import type { PropertyData } from '../lib/types'

function Gallery({ images, title }: { images: PropertyData['images']; title: string }) {
  const [i, setI] = useState(0)
  if (!images.length)
    return (
      <div className="grid aspect-[16/9] place-items-center rounded-[16px] bg-white text-slate-soft">
        <span className="flex items-center gap-2">
          <ImageOff className="size-5" /> No photos yet
        </span>
      </div>
    )
  const go = (d: number) => setI((x) => (x + d + images.length) % images.length)
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-[16px] bg-navy/5">
        <img src={images[i].url} alt={images[i].altText ?? `${title}, photo ${i + 1}`} className="size-full object-cover" />
        {images.length > 1 && (
          <>
            <button onClick={() => go(-1)} className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white" aria-label="Previous photo">
              <ChevronLeft className="size-5" />
            </button>
            <button onClick={() => go(1)} className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white" aria-label="Next photo">
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-navy/80 px-2.5 py-1 text-xs font-semibold text-white">
              {i + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button key={img.id} onClick={() => setI(idx)} className={`shrink-0 overflow-hidden rounded-lg border-2 ${idx === i ? 'border-teal' : 'border-transparent opacity-75 hover:opacity-100'}`} aria-label={`Show photo ${idx + 1}`} aria-current={idx === i}>
              <img src={img.url} alt="" className="h-16 w-24 object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function EnquiryBox({ p, existing }: { p: PropertyData; existing: string | null }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [msg, setMsg] = useState(`Hi, I’m interested in “${p.title}”. Is it available from ${date(p.availableFrom, { day: 'numeric', month: 'long' })}?`)
  const [loading, setLoading] = useState(false)
  if (!user)
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-soft">Log in as a student to contact the owner. Your phone number stays private.</p>
        <ButtonLink to={`/login?next=/properties/${p.id}`} className="w-full">
          Log in to contact owner
        </ButtonLink>
      </div>
    )
  if (user.role !== 'STUDENT') return <p className="text-sm text-slate-soft">Only student accounts can send enquiries.</p>
  if (existing)
    return (
      <div className="space-y-3">
        <Notice tone="success">You’ve already contacted this owner.</Notice>
        <ButtonLink to={`/messages/${existing}`} variant="dark" className="w-full">
          <MessageSquare className="size-4" /> Open conversation
        </ButtonLink>
      </div>
    )
  const send = async () => {
    if (msg.trim().length < 5) return toast.error('Write a short message to the owner.')
    setLoading(true)
    try {
      const r = await api<{ conversationId: string }>(`/properties/${p.id}/enquiries`, { body: { message: msg } })
      toast.success('Enquiry sent to the owner')
      navigate(`/messages/${r.conversationId}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="space-y-3">
      <Textarea label="Message to the owner" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={1000} />
      <Button className="w-full" loading={loading} onClick={send}>
        Send enquiry
      </Button>
    </div>
  )
}

export default function PropertyDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['property', id], queryFn: () => api<{ property: PropertyData; viewer: { saved: boolean; enquiryConversationId: string | null } | null; isOwner: boolean }>(`/properties/${id}`) })
  const save = useSaveProperty()
  const [report, setReport] = useState(false)
  useSeo(q.data?.property.title ?? 'Property', q.data ? `${inr(q.data.property.rent)}/month ${label('propertyType', q.data.property.propertyType)} in ${q.data.property.location.name}, Pune.` : undefined)
  if (q.isLoading) return <Spinner />
  if (q.error) return <div className="container-page py-10"><ErrorState error={q.error} /></div>
  const { property: p, viewer, isOwner } = q.data!
  const saved = viewer?.saved ?? false

  return (
    <div className="container-page py-8">
      <button onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-soft hover:text-navy">
        <ChevronLeft className="size-4" /> Back to results
      </button>
      {(isOwner || user?.role === 'ADMIN') && p.status !== 'APPROVED' && (
        <Notice tone="warn" className="mb-4">
          This listing is <strong>{label('listingStatus', p.status)}</strong> and isn’t visible to students.{p.moderationNote && <> Moderator note: {p.moderationNote}</>}
        </Notice>
      )}
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-8">
          <Gallery images={p.images} title={p.title} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="navy">{label('propertyType', p.propertyType)}</Pill>
              <ListingStatusPill status={p.status} availability={p.availability} />
              {p.sharedAccommodation && <Pill>Shared accommodation</Pill>}
            </div>
            <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{p.title}</h1>
            <p className="mt-2 flex items-start gap-1.5 text-slate-soft">
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span>
                {p.address ?? `${p.location.name}, ${p.location.city}`}
                {p.landmark && <>, {p.landmark}</>}
                {p.nearbyCollege && <span className="block text-sm">Near {p.nearbyCollege.name}</span>}
                {!p.address && <span className="block text-xs">Exact address is shared by the owner after you get in touch.</span>}
              </span>
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-[16px] border border-line bg-white p-5 sm:grid-cols-4">
            {[
              { icon: BedDouble, k: 'Bedrooms', v: p.bedrooms },
              { icon: Bath, k: 'Bathrooms', v: p.bathrooms },
              { icon: Users, k: 'Rooms available', v: p.availableRooms },
              { icon: Sofa, k: 'Furnishing', v: label('furnishing', p.furnishing) },
            ].map((x) => (
              <div key={x.k}>
                <dt className="flex items-center gap-1.5 text-sm text-slate-soft">
                  <x.icon className="size-4" /> {x.k}
                </dt>
                <dd className="mt-0.5 text-lg font-bold text-navy">{x.v}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h2 className="text-xl font-bold">About this place</h2>
            <p className="mt-3 max-w-[70ch] whitespace-pre-line text-ink/90">{p.description}</p>
          </section>
          {p.amenities.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">Amenities</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {p.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-ink">
                    <Check className="size-4 text-teal-700" /> {a}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {p.rules && (
            <section>
              <h2 className="text-xl font-bold">Rules and restrictions</h2>
              <p className="mt-3 max-w-[70ch] whitespace-pre-line text-ink/90">{p.rules}</p>
            </section>
          )}
          <p className="text-sm text-slate-soft">
            Posted {date(p.createdAt)}. {p.status === 'APPROVED' ? 'Reviewed by the Rentora team before publishing.' : ''}
          </p>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <section className="card p-6">
            <p className="text-3xl font-extrabold text-navy">
              {inr(p.rent)}
              <span className="text-base font-medium text-slate-soft">/month</span>
            </p>
            <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-soft">Security deposit</dt>
                <dd className="font-semibold">{inr(p.deposit)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-soft">Maintenance</dt>
                <dd className="font-semibold">{p.maintenance ? `${inr(p.maintenance)}/month` : 'Included or none'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="flex items-center gap-1 text-slate-soft">
                  <CalendarDays className="size-4" /> Available from
                </dt>
                <dd className="font-semibold">{date(p.availableFrom)}</dd>
              </div>
            </dl>
            {!isOwner && (
              <div className="mt-5 flex gap-2">
                <div className="flex-1">
                  <a href="#contact" className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-teal px-4 font-semibold text-white hover:bg-teal-700">
                    <MessageSquare className="size-4" /> Contact owner
                  </a>
                </div>
                <SaveButton saved={saved} loading={save.pending} onToggle={() => save.toggle(p.id, saved)} />
              </div>
            )}
            {isOwner && (
              <ButtonLink to={`/owner/properties/${p.id}/edit`} variant="secondary" className="mt-5 w-full">
                Edit listing
              </ButtonLink>
            )}
          </section>

          {p.owner && (
            <section className="card p-6">
              <div className="flex items-center gap-3">
                <Avatar src={p.owner.photoUrl} name={p.owner.displayName} size={48} />
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-bold text-navy">
                    {p.owner.displayName} {p.owner.verified && <VerifiedBadge label="Verified owner" />}
                  </p>
                  <p className="text-sm text-slate-soft">
                    {label('ownerType', p.owner.ownerType)}, on Rentora since {date(p.owner.memberSince, { month: 'short', year: 'numeric' })}
                  </p>
                </div>
              </div>
            </section>
          )}

          {!isOwner && p.status === 'APPROVED' && (
            <section id="contact" className="card scroll-mt-24 p-6">
              <h2 className="mb-3 text-lg font-bold">Send an enquiry</h2>
              <EnquiryBox p={p} existing={viewer?.enquiryConversationId ?? null} />
            </section>
          )}

          <div className="flex items-start gap-2 px-1 text-sm text-slate-soft">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              Visit before paying anything, and never send a deposit to hold a room you haven’t seen. <Link to="/safety" className="underline">Safety tips</Link>
            </p>
          </div>
          {user && !isOwner && (
            <button onClick={() => setReport(true)} className="inline-flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-soft hover:text-danger">
              <Flag className="size-4" /> Report listing
            </button>
          )}
        </aside>
      </div>
      <ReportDialog open={report} onClose={() => setReport(false)} kind="property" targetId={p.id} name={p.title} />
    </div>
  )
}
