import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { api, upload, ApiError } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useSeo } from '../../lib/hooks'
import { Avatar, Button, Input, PageHeader, Select, Textarea, VerifiedBadge } from '../../components/ui'
import { useToast } from '../../components/ui/Toast'
import { options } from '../../lib/format'
import { compressImage, validateImage } from '../../lib/image'
import type { Me } from '../../lib/types'

export default function OwnerProfile() {
  useSeo('Owner profile')
  const { user, setUser } = useAuth()
  const toast = useToast()
  const o = user!.owner!
  const [f, setF] = useState({ displayName: o.displayName, ownerType: o.ownerType, bio: o.bio ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  const save = async () => {
    setSaving(true)
    try {
      const r = await api<{ user: Me }>('/owners/me', { method: 'PUT', body: f })
      setUser(r.user)
      setErrors({})
      toast.success('Profile saved')
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields)
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  const onPhoto = async (file?: File) => {
    if (!file) return
    const p = validateImage(file)
    if (p) return toast.error(p)
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('photo', await compressImage(file, 800))
      const r = await upload<{ user: Me }>('/owners/me/photo', fd)
      setUser(r.user)
      toast.success('Photo updated')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container-page max-w-3xl py-10">
      <PageHeader title="Owner profile" description="Students see your display name, photo, owner type and how long you’ve been on Rentora. Your email and phone stay private." />
      <div className="card space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar src={o.photoUrl} name={f.displayName} size={80} />
          <div className="flex-1">
            {o.verificationStatus === 'VERIFIED' ? <VerifiedBadge label="Verified owner" /> : <p className="text-sm text-slate-soft">Not verified yet</p>}
          </div>
          <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} aria-label="Upload photo" />
          <Button variant="secondary" loading={busy} onClick={() => ref.current?.click()}>
            <Camera className="size-4" /> {o.photoUrl ? 'Change photo' : 'Upload photo'}
          </Button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Display name" value={f.displayName} onChange={(e) => setF((x) => ({ ...x, displayName: e.target.value }))} error={errors.displayName} required />
          <Select label="You are a…" value={f.ownerType} onChange={(e) => setF((x) => ({ ...x, ownerType: e.target.value }))} options={options('ownerType')} />
          <Textarea label="About you" value={f.bio} onChange={(e) => setF((x) => ({ ...x, bio: e.target.value }))} maxLength={600} className="sm:col-span-2" placeholder="How long you’ve rented to students, how quickly you reply, anything students should know." />
        </div>
        <Button loading={saving} onClick={save}>
          Save changes
        </Button>
      </div>
    </div>
  )
}
