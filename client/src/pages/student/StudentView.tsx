import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Flag, Ban, MessageSquare, UserPlus, Clock, Check, GraduationCap, MapPin } from 'lucide-react'
import { api } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { Avatar, Button, ErrorState, Notice, Pill, Spinner, VerifiedBadge, Modal } from '../../components/ui'
import { ConnectDialog, MatchBreakdown, ReportDialog, SaveButton, useStudentActions } from '../../components/domain'
import { budgetRange, label, monthYear, yearLabel } from '../../lib/format'
import { useToast } from '../../components/ui/Toast'
import type { MatchFactor, StudentCardData } from '../../lib/types'

export default function StudentView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['student', id],
    queryFn: () =>
      api<{ profile: StudentCardData & { joinedAt: string }; compatibility: { score: number; factors: MatchFactor[] } | null; relationship: any; isSelf: boolean }>(`/students/${id}`),
  })
  const { save, connect } = useStudentActions()
  const [dialog, setDialog] = useState<'connect' | 'report' | 'block' | null>(null)
  useSeo(q.data ? `${q.data.profile.displayName}'s profile` : 'Student profile')
  const block = useMutation({
    mutationFn: (blocked: boolean) => (blocked ? api(`/users/blocks/${id}`, { method: 'DELETE' }) : api('/users/blocks', { body: { userId: id } })),
    onSuccess: (_d, wasBlocked) => {
      toast.success(wasBlocked ? 'Unblocked' : 'Blocked. They can no longer contact you.')
      setDialog(null)
      qc.invalidateQueries({ queryKey: ['student', id] })
      qc.invalidateQueries({ queryKey: ['roommates'] })
      if (!wasBlocked) navigate('/roommates')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  if (q.isLoading) return <Spinner />
  if (q.error) return <div className="container-page py-10"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
  const { profile: p, compatibility, relationship: rel, isSelf } = q.data!
  const conn = rel?.connection
  const pref = p.preference ?? {}
  const prefRows = [
    ['Cleanliness', pref.cleanliness ? `${pref.cleanliness} of 5` : null],
    ['Noise tolerance', pref.noiseTolerance ? `${pref.noiseTolerance} of 5` : null],
    ['Sleep', pref.sleepSchedule ? label('sleepSchedule', pref.sleepSchedule) : null],
    ['Study', pref.studyHabit ? label('studyHabit', pref.studyHabit) : null],
    ['Smoking', pref.smoking ? label('smoking', pref.smoking) : null],
    ['Food', pref.food ? label('food', pref.food) : null],
    ['Social', pref.socialStyle ? label('socialStyle', pref.socialStyle) : null],
    ['Guests', pref.guests ? label('guests', pref.guests) : null],
    ['Pets', pref.pets ? label('pets', pref.pets) : null],
  ].filter(([, v]) => v) as [string, string][]

  const openChat = async () => {
    try {
      const r = await api<{ conversationId: string }>('/messages/conversations', { body: { userId: id } })
      navigate(`/messages/${r.conversationId}`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <div className="container-page max-w-5xl py-8">
      <button onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-soft hover:text-navy">
        <ChevronLeft className="size-4" /> Back
      </button>
      {isSelf && <Notice className="mb-6">This is how other students see your profile. <Link to="/profile" className="font-semibold text-teal-700 underline">Edit profile</Link></Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <Avatar src={p.photoUrl} name={p.displayName} size={96} />
              <div className="flex-1">
                <h1 className="flex flex-wrap items-center gap-2 text-3xl font-extrabold">
                  {p.displayName} {p.verified && <VerifiedBadge label="Verified student" />}
                </h1>
                <p className="mt-1 flex items-center gap-1.5 text-slate-soft">
                  <GraduationCap className="size-4" aria-hidden />
                  {[p.college?.name, p.course, yearLabel(p.yearOfStudy)].filter(Boolean).join(', ') || 'College not shared'}
                </p>
                {p.gender && <p className="mt-1 text-sm text-slate-soft">{label('gender', p.gender)}</p>}
              </div>
            </div>
            {!isSelf && rel && !rel.blockedByMe && (
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                {!conn && (
                  <Button onClick={() => setDialog('connect')}>
                    <UserPlus className="size-4" /> Connect
                  </Button>
                )}
                {conn?.status === 'PENDING' && conn.direction === 'outgoing' && (
                  <>
                    <Pill tone="amber">
                      <Clock className="size-3.5" /> Request sent
                    </Pill>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => api(`/connections/${conn.id}/cancel`, { method: 'POST' }).then(() => { toast.success('Request withdrawn'); q.refetch() }, (e) => toast.error(e.message))}
                    >
                      Withdraw request
                    </Button>
                  </>
                )}
                {conn?.status === 'PENDING' && conn.direction === 'incoming' && (
                  <Button onClick={() => api(`/connections/${conn.id}/accept`, { method: 'POST' }).then(() => { toast.success('Connected'); q.refetch() }, (e) => toast.error(e.message))}>
                    <Check className="size-4" /> Accept request
                  </Button>
                )}
                {conn?.status === 'ACCEPTED' && (
                  <Button variant="dark" onClick={openChat}>
                    <MessageSquare className="size-4" /> Message
                  </Button>
                )}
                {conn?.status === 'REJECTED' && conn.direction === 'outgoing' && <Pill>Request declined</Pill>}
                <SaveButton saved={rel.saved} loading={save.isPending} onToggle={() => save.mutate({ id: p.userId, saved: rel.saved })} />
                <div className="ml-auto flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setDialog('report')}>
                    <Flag className="size-4" /> Report
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDialog('block')}>
                    <Ban className="size-4" /> Block
                  </Button>
                </div>
              </div>
            )}
            {rel?.blockedByMe && (
              <Notice className="mt-6">
                You blocked {p.displayName}.{' '}
                <button className="font-semibold text-teal-700 underline" onClick={() => block.mutate(true)}>
                  Unblock
                </button>
              </Notice>
            )}
          </section>

          {p.bio && (
            <section className="card p-6 sm:p-8">
              <h2 className="text-lg font-bold">About {p.displayName}</h2>
              <p className="mt-2 whitespace-pre-line text-ink/90">{p.bio}</p>
            </section>
          )}

          <section className="card p-6 sm:p-8">
            <h2 className="text-lg font-bold">Looking for</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              {[
                ['Budget', budgetRange(p.budgetMin, p.budgetMax)],
                ['Preferred area', p.preferredLocation ? `${p.preferredLocation.name}, ${p.preferredLocation.city}` : 'Not set'],
                ['Move-in', monthYear(p.moveInDate)],
                ['Accommodation', p.accommodationType ? label('accommodationType', p.accommodationType) : 'Not set'],
                ['Room sharing', p.roomSharing ? label('roomSharing', p.roomSharing) : 'Not set'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-slate-soft">{k}</dt>
                  <dd className="font-semibold text-navy">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-6 sm:p-8">
            <h2 className="text-lg font-bold">Lifestyle</h2>
            {prefRows.length ? (
              <dl className="mt-4 grid gap-4 sm:grid-cols-3">
                {prefRows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-sm text-slate-soft">{k}</dt>
                    <dd className="font-semibold text-navy">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-slate-soft">{p.displayName} hasn’t shared lifestyle preferences yet.</p>
            )}
            {pref.otherNotes && <p className="mt-4 border-t border-line pt-4 text-ink/90">{pref.otherNotes}</p>}
          </section>
        </div>

        <aside className="space-y-6">
          {compatibility && (
            <section className="card p-6 lg:sticky lg:top-24">
              <MatchBreakdown factors={compatibility.factors} score={compatibility.score} />
            </section>
          )}
          {!compatibility && !isSelf && (
            <Notice>
              <MapPin className="mb-1 inline size-4" /> Complete your own profile to see how compatible you are.
            </Notice>
          )}
        </aside>
      </div>

      {!isSelf && (
        <>
          <ConnectDialog open={dialog === 'connect'} onClose={() => setDialog(null)} name={p.displayName} loading={connect.isPending} onSend={(m) => connect.mutate({ id: p.userId, message: m || undefined }, { onSuccess: () => { setDialog(null); q.refetch() } })} />
          <ReportDialog open={dialog === 'report'} onClose={() => setDialog(null)} kind="user" targetId={p.userId} name={p.displayName} />
          <Modal
            open={dialog === 'block'}
            onClose={() => setDialog(null)}
            title={`Block ${p.displayName}?`}
            footer={
              <>
                <Button variant="secondary" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button variant="danger" loading={block.isPending} onClick={() => block.mutate(false)}>
                  Block
                </Button>
              </>
            }
          >
            <p className="text-sm text-ink/85">You won’t see each other in discovery, any connection is removed, and neither of you can send messages. You can unblock later from account settings.</p>
          </Modal>
        </>
      )}
    </div>
  )
}
