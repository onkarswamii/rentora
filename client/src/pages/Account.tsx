import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useSeo, useAppConfig } from '../lib/hooks'
import { Button, EmptyState, Input, Modal, Notice, PageHeader, Spinner, cx } from '../components/ui'
import { useToast } from '../components/ui/Toast'
import { timeAgo, date } from '../lib/format'
import type { Me } from '../lib/types'

export function Notifications() {
  useSeo('Notifications')
  const qc = useQueryClient()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['notifications', 'all'], queryFn: () => api<{ items: any[]; unread: number }>('/notifications?take=100') })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] })
  }
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: refresh })
  return (
    <div className="container-page max-w-3xl py-10">
      <PageHeader
        title="Notifications"
        actions={
          q.data && q.data.unread > 0 ? (
            <Button variant="secondary" loading={readAll.isPending} onClick={() => readAll.mutate()}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.items.length ? (
        <EmptyState icon={<Bell className="size-5" />} title="No notifications yet" body="Connection requests, replies, enquiries and verification updates will appear here." />
      ) : (
        <ul className="card divide-y divide-line">
          {q.data.items.map((n) => (
            <li key={n.id}>
              <button
                className={cx('flex w-full gap-3 px-5 py-4 text-left hover:bg-mist', !n.readAt && 'bg-mint/40')}
                onClick={async () => {
                  if (!n.readAt) await api(`/notifications/${n.id}/read`, { method: 'POST' }).then(refresh)
                  if (n.link) navigate(n.link)
                }}
              >
                <span className={cx('mt-2 size-2 shrink-0 rounded-full', n.readAt ? 'bg-line' : 'bg-teal')} aria-label={n.readAt ? 'Read' : 'Unread'} />
                <span className="flex-1">
                  <span className="block font-semibold text-navy">{n.title}</span>
                  {n.body && <span className="block text-sm text-ink/80">{n.body}</span>}
                  <span className="block text-xs text-slate-soft">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Settings() {
  useSeo('Account settings')
  const { user, setUser, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const config = useAppConfig()
  const [acc, setAcc] = useState({ fullName: user!.fullName, phone: user!.phone ?? '' })
  const [accErr, setAccErr] = useState<Record<string, string>>({})
  const [pw, setPw] = useState({ currentPassword: '', password: '', confirmPassword: '' })
  const [pwErr, setPwErr] = useState<Record<string, string>>({})
  const [del, setDel] = useState(false)
  const [delPw, setDelPw] = useState('')
  const [delErr, setDelErr] = useState('')
  const blocks = useQuery({ queryKey: ['blocks'], queryFn: () => api<{ items: { userId: string; displayName: string; blockedAt: string }[] }>('/users/blocks') })

  const saveAcc = useMutation({
    mutationFn: () => api<{ user: Me }>('/users/me', { method: 'PATCH', body: { fullName: acc.fullName, ...(acc.phone ? { phone: acc.phone } : {}) } }),
    onSuccess: (r) => {
      setUser(r.user)
      setAccErr({})
      toast.success('Account details saved')
    },
    onError: (e) => {
      if (e instanceof ApiError) setAccErr(e.fields)
      toast.error(e.message)
    },
  })
  const changePw = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await api('/auth/change-password', { body: pw })
      setPw({ currentPassword: '', password: '', confirmPassword: '' })
      setPwErr({})
      toast.success('Password changed. Other devices have been signed out.')
    } catch (err) {
      if (err instanceof ApiError) setPwErr(err.fields)
      toast.error((err as Error).message)
    }
  }
  const resend = useMutation({
    mutationFn: () => api<{ emailDelivery?: string; devVerificationLink?: string; alreadyVerified?: boolean }>('/auth/resend-verification', { method: 'POST' }),
    onSuccess: (r) => {
      if (r.alreadyVerified) return refresh()
      if (r.emailDelivery === 'sent') toast.success('Verification email sent')
      else toast.error('Email service isn’t configured yet, so verification emails can’t be sent.')
      if (r.devVerificationLink) console.info('[dev] verification link', r.devVerificationLink)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const unblock = useMutation({ mutationFn: (id: string) => api(`/users/blocks/${id}`, { method: 'DELETE' }), onSuccess: () => { blocks.refetch(); toast.success('Unblocked') } })
  const deleteAccount = async () => {
    setDelErr('')
    try {
      await api('/users/me', { method: 'DELETE', body: { password: delPw } })
      setUser(null)
      toast.success('Your account has been deleted')
      navigate('/')
    } catch (e) {
      setDelErr((e as Error).message)
    }
  }

  return (
    <div className="container-page max-w-3xl space-y-6 py-10">
      <PageHeader title="Account settings" />
      <section className="card p-6 sm:p-8">
        <h2 className="text-lg font-bold">Account details</h2>
        <p className="text-sm text-slate-soft">Private: never shown to other users.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Input label="Full name" value={acc.fullName} onChange={(e) => setAcc((a) => ({ ...a, fullName: e.target.value }))} error={accErr.fullName} />
          <Input label="Mobile number" type="tel" value={acc.phone} onChange={(e) => setAcc((a) => ({ ...a, phone: e.target.value }))} error={accErr.phone} />
          <div className="sm:col-span-2">
            <p className="text-sm font-semibold text-navy">Email</p>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-ink">
              {user!.email}
              {user!.emailVerified ? (
                <span className="text-sm text-teal-700">Verified</span>
              ) : (
                <button className="text-sm font-semibold text-teal-700 underline" onClick={() => resend.mutate()} disabled={resend.isPending}>
                  Send verification email
                </button>
              )}
            </p>
            {!user!.emailVerified && config.data && !config.data.emailConfigured && <p className="mt-1 text-sm text-slate-soft">Email delivery is pending configuration on this server.</p>}
          </div>
        </div>
        <Button className="mt-5" loading={saveAcc.isPending} onClick={() => saveAcc.mutate()}>
          Save details
        </Button>
      </section>

      <form onSubmit={changePw} className="card p-6 sm:p-8">
        <h2 className="text-lg font-bold">Change password</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} error={pwErr.currentPassword} />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} error={pwErr.password} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))} error={pwErr.confirmPassword} />
        </div>
        <Button type="submit" variant="secondary" className="mt-5">
          Change password
        </Button>
      </form>

      {user!.role !== 'ADMIN' && (
        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-bold">Blocked accounts</h2>
          {blocks.data?.items.length ? (
            <ul className="mt-3 divide-y divide-line">
              {blocks.data.items.map((b) => (
                <li key={b.userId} className="flex items-center justify-between py-3">
                  <span>
                    <span className="font-semibold text-navy">{b.displayName}</span>
                    <span className="block text-sm text-slate-soft">Blocked {date(b.blockedAt)}</span>
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => unblock.mutate(b.userId)}>
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-soft">You haven’t blocked anyone.</p>
          )}
        </section>
      )}

      {user!.role !== 'ADMIN' && (
        <section className="rounded-[16px] border border-[#f6c9b5] bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-danger">Delete account</h2>
          <p className="mt-1 max-w-xl text-sm text-ink/80">
            This permanently erases your profile, photos, saved items and verification documents, removes your listings and signs you out everywhere. Messages you sent stay visible to the other person as “Deleted user”.
          </p>
          <Button variant="danger" className="mt-4" onClick={() => setDel(true)}>
            Delete my account
          </Button>
        </section>
      )}
      <Modal
        open={del}
        onClose={() => setDel(false)}
        title="Delete your account?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDel(false)}>
              Keep my account
            </Button>
            <Button variant="danger" disabled={!delPw} onClick={deleteAccount}>
              Delete permanently
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Notice tone="danger">This can’t be undone.</Notice>
          <Input label="Enter your password to confirm" type="password" autoComplete="current-password" value={delPw} onChange={(e) => setDelPw(e.target.value)} error={delErr} />
        </div>
      </Modal>
    </div>
  )
}
