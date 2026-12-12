import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Camera, Eye, Trash2 } from 'lucide-react'
import { api, upload, ApiError } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useColleges, useLocations, useSeo } from '../../lib/hooks'
import { Avatar, Button, Checkbox, Input, Notice, PageHeader, Select, Textarea, cx } from '../../components/ui'
import { useToast } from '../../components/ui/Toast'
import { options, toInputDate } from '../../lib/format'
import { compressImage, validateImage } from '../../lib/image'
import type { Me, Preference } from '../../lib/types'

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-24 p-6 sm:p-8" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-lg font-bold">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-slate-soft">{description}</p>}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function Scale({ label, value, onChange, low, high }: { label: string; value?: number | null; onChange: (v: number | null) => void; low: string; high: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-semibold text-navy">{label}</legend>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(value === n ? null : n)}
            aria-pressed={value === n}
            aria-label={`${label}: ${n} of 5`}
            className={cx('h-10 flex-1 rounded-lg border text-sm font-bold transition-colors', value === n ? 'border-teal bg-teal text-white' : 'border-line bg-white text-navy hover:border-navy/30')}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-slate-soft">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
  )
}

const triState = [
  { value: '', label: 'No answer' },
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
]

export default function ProfileEdit() {
  useSeo('Edit profile')
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const colleges = useColleges()
  const locations = useLocations()
  const s = user!.student!
  const OTHER = '__other'

  const [f, setF] = useState({
    displayName: s.displayName,
    collegeId: s.collegeId ?? (s.collegeOther ? OTHER : ''),
    collegeOther: s.collegeOther ?? '',
    course: s.course ?? '',
    yearOfStudy: s.yearOfStudy ? String(s.yearOfStudy) : '',
    gender: s.gender ?? '',
    showGender: s.showGender,
    currentLocation: s.currentLocation ?? '',
    preferredLocationId: s.preferredLocationId ?? '',
    bio: s.bio ?? '',
    budgetMin: s.budgetMin != null ? String(s.budgetMin) : '',
    budgetMax: s.budgetMax != null ? String(s.budgetMax) : '',
    moveInDate: toInputDate(s.moveInDate),
    accommodationType: s.accommodationType ?? '',
    roomSharing: s.roomSharing ?? '',
    lookingForRoommate: s.lookingForRoommate,
    visibility: s.visibility,
    showOnHomePage: s.showOnHomePage,
  })
  const [pref, setPref] = useState<Preference>(s.preference ?? {})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const setP = (k: keyof Preference) => (e: { target: { value: string } }) => setPref((x) => ({ ...x, [k]: e.target.value || null }))
  const setPBool = (k: keyof Preference) => (e: { target: { value: string } }) => setPref((x) => ({ ...x, [k]: e.target.value === '' ? null : e.target.value === 'true' }))

  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }, [])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (f.displayName.trim().length < 2) errs.displayName = 'Enter a display name.'
    if (f.budgetMin && f.budgetMax && Number(f.budgetMin) > Number(f.budgetMax)) errs.budgetMax = 'Maximum must be at least the minimum.'
    if (f.budgetMax && Number(f.budgetMax) < 500) errs.budgetMax = 'Enter a realistic monthly budget.'
    setErrors(errs)
    if (Object.keys(errs).length) return toast.error('Please fix the highlighted fields.')
    setSaving(true)
    try {
      const num = (v: string) => (v === '' ? null : Number(v))
      const { user: u } = await api<{ user: Me }>('/students/me', {
        method: 'PUT',
        body: {
          displayName: f.displayName,
          collegeId: f.collegeId && f.collegeId !== OTHER ? f.collegeId : null,
          collegeOther: f.collegeId === OTHER ? f.collegeOther : null,
          course: f.course,
          yearOfStudy: num(f.yearOfStudy),
          gender: f.gender || null,
          showGender: f.showGender,
          currentLocation: f.currentLocation,
          preferredLocationId: f.preferredLocationId || null,
          bio: f.bio,
          budgetMin: num(f.budgetMin),
          budgetMax: num(f.budgetMax),
          moveInDate: f.moveInDate || null,
          accommodationType: f.accommodationType || null,
          roomSharing: f.roomSharing || null,
          lookingForRoommate: f.lookingForRoommate,
          visibility: f.visibility,
          showOnHomePage: f.visibility === 'PUBLIC' && f.showOnHomePage,
          preference: {
            cleanliness: pref.cleanliness ?? null,
            noiseTolerance: pref.noiseTolerance ?? null,
            sleepSchedule: pref.sleepSchedule ?? null,
            studyHabit: pref.studyHabit ?? null,
            smoking: pref.smoking ?? null,
            okWithSmoker: pref.okWithSmoker ?? null,
            food: pref.food ?? null,
            okWithNonVeg: pref.okWithNonVeg ?? null,
            socialStyle: pref.socialStyle ?? null,
            pets: pref.pets ?? null,
            guests: pref.guests ?? null,
            drinkingOk: pref.drinkingOk ?? null,
            otherNotes: pref.otherNotes ?? null,
          },
        },
      })
      setUser(u)
      toast.success('Profile saved')
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields)
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const onPhoto = async (file?: File) => {
    if (!file) return
    const problem = validateImage(file)
    if (problem) return toast.error(problem)
    setPhotoBusy(true)
    try {
      const fd = new FormData()
      fd.append('photo', await compressImage(file, 800))
      const { user: u } = await upload<{ user: Me }>('/students/me/photo', fd)
      setUser(u)
      toast.success('Photo updated')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setPhotoBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removePhoto = async () => {
    setPhotoBusy(true)
    try {
      const { user: u } = await api<{ user: Me }>('/students/me/photo', { method: 'DELETE' })
      setUser(u)
      toast.success('Photo removed')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <div className="container-page max-w-4xl py-10">
      {params.get('welcome') && <Notice tone="success" className="mb-6">Welcome to Rentora! Fill in your budget, move-in date and lifestyle so we can calculate matches.</Notice>}
      <PageHeader
        title="Your profile"
        description={`Profile ${s.completion.percent}% complete. Your email and phone number are never shown to other users.`}
        actions={
          <Link to={`/students/${user!.id}`} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-white px-4 font-semibold text-navy hover:bg-mist">
            <Eye className="size-4" /> Preview profile
          </Link>
        }
      />
      <form onSubmit={save} className="space-y-6" noValidate>
        <section className="card flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:p-8" aria-label="Profile photo">
          <Avatar src={s.photoUrl} name={f.displayName || 'S'} size={88} />
          <div className="flex-1">
            <p className="font-bold text-navy">Profile photo</p>
            <p className="text-sm text-slate-soft">A clear photo of your face helps people trust your profile. JPG, PNG or WebP.</p>
          </div>
          <div className="flex gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="photo-input" onChange={(e) => onPhoto(e.target.files?.[0])} />
            <Button type="button" variant="secondary" loading={photoBusy} onClick={() => fileRef.current?.click()}>
              <Camera className="size-4" /> {s.photoUrl ? 'Change photo' : 'Upload photo'}
            </Button>
            {s.photoUrl && (
              <Button type="button" variant="ghost" disabled={photoBusy} onClick={removePhoto} aria-label="Remove photo">
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        </section>

        <Section id="personal" title="Personal information">
          <Input label="Display name" value={f.displayName} onChange={set('displayName')} error={errors.displayName} hint="Shown instead of your full name." required />
          <Input label="Where you live now" value={f.currentLocation} onChange={set('currentLocation')} error={errors.currentLocation} />
          <Select
            label="College / university"
            value={f.collegeId}
            onChange={set('collegeId')}
            error={errors.collegeId}
            placeholder="Select your college"
            options={[...(colleges.data ?? []).map((c) => ({ value: c.id, label: c.shortName ? `${c.name} (${c.shortName})` : c.name })), { value: OTHER, label: 'My college isn’t listed' }]}
            className="sm:col-span-2"
          />
          {f.collegeId === OTHER && <Input label="College name" value={f.collegeOther} onChange={set('collegeOther')} className="sm:col-span-2" />}
          <Input label="Course" value={f.course} onChange={set('course')} error={errors.course} />
          <Select label="Academic year" value={f.yearOfStudy} onChange={set('yearOfStudy')} placeholder="Select year" options={[1, 2, 3, 4, 5, 6].map((y) => ({ value: String(y), label: `Year ${y}` }))} />
          <Textarea label="Short introduction" value={f.bio} onChange={set('bio')} maxLength={600} error={errors.bio} placeholder="What are you studying, what’s your routine like, and what are you looking for in a roommate?" hint={`${f.bio.length}/600`} className="sm:col-span-2" />
          <Select label="Gender (optional)" value={f.gender} onChange={set('gender')} placeholder="Prefer not to answer" options={options('gender')} hint="Never used in match scores." />
          <div className="self-end pb-2">
            <Checkbox label="Show my gender on my profile" checked={f.showGender} onChange={(v) => setF((x) => ({ ...x, showGender: v }))} />
          </div>
        </Section>

        <Section id="accommodation" title="Accommodation" description="These answers drive budget, location and move-in matching.">
          <Select label="Preferred area" value={f.preferredLocationId} onChange={set('preferredLocationId')} placeholder="Select an area" options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))} />
          <Input label="Preferred move-in date" type="date" value={f.moveInDate} onChange={set('moveInDate')} />
          <Input label="Monthly budget minimum (₹)" inputMode="numeric" value={f.budgetMin} onChange={(e) => setF((x) => ({ ...x, budgetMin: e.target.value.replace(/\D/g, '') }))} error={errors.budgetMin} />
          <Input label="Monthly budget maximum (₹)" inputMode="numeric" value={f.budgetMax} onChange={(e) => setF((x) => ({ ...x, budgetMax: e.target.value.replace(/\D/g, '') }))} error={errors.budgetMax} />
          <Select label="Accommodation type" value={f.accommodationType} onChange={set('accommodationType')} placeholder="No preference set" options={options('accommodationType')} />
          <Select label="Room sharing" value={f.roomSharing} onChange={set('roomSharing')} placeholder="No preference set" options={options('roomSharing')} />
          <div className="sm:col-span-2">
            <Checkbox label="I’m looking for a roommate" description="Turn off to stop appearing in roommate discovery." checked={f.lookingForRoommate} onChange={(v) => setF((x) => ({ ...x, lookingForRoommate: v }))} />
          </div>
        </Section>

        <Section id="preferences" title="Lifestyle" description="All optional. Only answers you and the other person both give are compared.">
          <Scale label="Cleanliness" value={pref.cleanliness} onChange={(v) => setPref((x) => ({ ...x, cleanliness: v }))} low="Relaxed" high="Very tidy" />
          <Scale label="Noise tolerance" value={pref.noiseTolerance} onChange={(v) => setPref((x) => ({ ...x, noiseTolerance: v }))} low="Need quiet" high="Noise is fine" />
          <Select label="Sleeping schedule" value={pref.sleepSchedule ?? ''} onChange={setP('sleepSchedule')} placeholder="No answer" options={options('sleepSchedule')} />
          <Select label="Study habits" value={pref.studyHabit ?? ''} onChange={setP('studyHabit')} placeholder="No answer" options={options('studyHabit')} />
          <Select label="Smoking" value={pref.smoking ?? ''} onChange={setP('smoking')} placeholder="No answer" options={options('smoking')} />
          <Select label="OK living with a smoker?" value={pref.okWithSmoker == null ? '' : String(pref.okWithSmoker)} onChange={setPBool('okWithSmoker')} options={triState} />
          <Select label="Food habits" value={pref.food ?? ''} onChange={setP('food')} placeholder="No answer" options={options('food')} />
          <Select label="OK with non-veg cooked at home?" value={pref.okWithNonVeg == null ? '' : String(pref.okWithNonVeg)} onChange={setPBool('okWithNonVeg')} options={triState} />
          <Select label="Social lifestyle" value={pref.socialStyle ?? ''} onChange={setP('socialStyle')} placeholder="No answer" options={options('socialStyle')} />
          <Select label="Guests" value={pref.guests ?? ''} onChange={setP('guests')} placeholder="No answer" options={options('guests')} />
          <Select label="Pets" value={pref.pets ?? ''} onChange={setP('pets')} placeholder="No answer" options={options('pets')} />
          <Select label="OK with a roommate who drinks?" value={pref.drinkingOk == null ? '' : String(pref.drinkingOk)} onChange={setPBool('drinkingOk')} options={triState} />
          <Textarea label="Anything else a roommate should know?" value={pref.otherNotes ?? ''} onChange={setP('otherNotes')} maxLength={300} className="sm:col-span-2" />
        </Section>

        <Section id="privacy" title="Privacy and visibility">
          <Select
            label="Who can see my profile"
            value={f.visibility}
            onChange={set('visibility')}
            options={[
              { value: 'STUDENTS_ONLY', label: 'Signed-in students only' },
              { value: 'PUBLIC', label: 'Signed-in students, and my first name on the home page if I choose' },
              { value: 'HIDDEN', label: 'Hidden: don’t show me in discovery' },
            ]}
            className="sm:col-span-2"
          />
          {f.visibility === 'PUBLIC' && (
            <div className="sm:col-span-2">
              <Checkbox label="Show my first name, photo and college under “Recently joined” on the home page" checked={f.showOnHomePage} onChange={(v) => setF((x) => ({ ...x, showOnHomePage: v }))} />
            </div>
          )}
          <p className="text-sm text-slate-soft sm:col-span-2">
            Never visible to others: your full name, email, phone number and verification documents. To delete your account, go to <Link to="/settings" className="text-teal-700 underline">account settings</Link>.
          </p>
        </Section>

        <div className="sticky bottom-0 -mx-5 flex justify-end gap-3 border-t border-line bg-mist/95 px-5 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
          <Button type="submit" size="lg" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  )
}
