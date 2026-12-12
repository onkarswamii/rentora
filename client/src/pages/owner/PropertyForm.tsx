import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, X, Star } from 'lucide-react'
import { api, upload, ApiError } from '../../lib/api'
import { useColleges, useLocations, useSeo, useAppConfig } from '../../lib/hooks'
import { Button, Checkbox, Input, Notice, PageHeader, Select, Spinner, Textarea, cx } from '../../components/ui'
import { Chip } from '../../components/FilterPanel'
import { useToast } from '../../components/ui/Toast'
import { options, toInputDate } from '../../lib/format'
import { compressImage, validateImage } from '../../lib/image'
import type { PropertyData } from '../../lib/types'

const MAX_IMAGES = 12

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-6 sm:p-8">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  )
}

const empty = {
  title: '',
  description: '',
  addressLine: '',
  showExactAddress: false,
  locationId: '',
  nearbyCollegeId: '',
  landmark: '',
  rent: '',
  deposit: '',
  maintenance: '',
  propertyType: '',
  bedrooms: '1',
  bathrooms: '1',
  availableRooms: '1',
  furnishing: '',
  sharedAccommodation: false,
  amenities: [] as string[],
  rules: '',
  availableFrom: '',
}

export default function PropertyForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  useSeo(editing ? 'Edit property' : 'Add a property')
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const locations = useLocations()
  const colleges = useColleges()
  const config = useAppConfig()
  const amenitiesQ = useQuery({ queryKey: ['amenities'], queryFn: () => api<{ amenities: string[] }>('/properties/meta/amenities'), staleTime: Infinity })
  const existing = useQuery({ queryKey: ['property', id], queryFn: () => api<{ property: PropertyData }>(`/properties/${id}`), enabled: editing })

  const [f, setF] = useState(empty)
  const [images, setImages] = useState<PropertyData['images']>([])
  const [newFiles, setNewFiles] = useState<{ file: File; url: string }[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const p = existing.data?.property
    if (!p) return
    setF({
      title: p.title,
      description: p.description ?? '',
      addressLine: p.address ?? '',
      showExactAddress: p.showExactAddress,
      locationId: p.location.id,
      nearbyCollegeId: p.nearbyCollege?.id ?? '',
      landmark: p.landmark ?? '',
      rent: String(p.rent),
      deposit: String(p.deposit),
      maintenance: p.maintenance != null ? String(p.maintenance) : '',
      propertyType: p.propertyType,
      bedrooms: String(p.bedrooms),
      bathrooms: String(p.bathrooms),
      availableRooms: String(p.availableRooms),
      furnishing: p.furnishing,
      sharedAccommodation: p.sharedAccommodation,
      amenities: p.amenities,
      rules: p.rules ?? '',
      availableFrom: toInputDate(p.availableFrom),
    })
    setImages(p.images)
  }, [existing.data])

  const filesRef = useRef(newFiles)
  filesRef.current = newFiles
  useEffect(() => () => filesRef.current.forEach((n) => URL.revokeObjectURL(n.url)), [])

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const num = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, '') }))
  const total = images.length + newFiles.length

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const room = MAX_IMAGES - total
    const picked = Array.from(list)
    const problems = picked.map(validateImage).filter(Boolean)
    if (problems.length) toast.error(problems[0]!)
    const ok = picked.filter((file) => !validateImage(file)).slice(0, room)
    if (picked.length > room) toast.error(`You can add up to ${MAX_IMAGES} photos.`)
    setNewFiles((n) => [...n, ...ok.map((file) => ({ file, url: URL.createObjectURL(file) }))])
    if (fileRef.current) fileRef.current.value = ''
  }

  const removeExisting = async (imgId: string) => {
    try {
      await api(`/properties/${id}/images/${imgId}`, { method: 'DELETE' })
      setImages((i) => i.filter((x) => x.id !== imgId))
      toast.success('Photo removed')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const makeCover = async (imgId: string) => {
    const order = [imgId, ...images.filter((i) => i.id !== imgId).map((i) => i.id)]
    try {
      await api(`/properties/${id}/images/order`, { method: 'PUT', body: { ids: order } })
      setImages((i) => order.map((oid) => i.find((x) => x.id === oid)!))
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const validate = () => {
    const e: Record<string, string> = {}
    if (f.title.trim().length < 8) e.title = 'Title should be at least 8 characters.'
    if (f.description.trim().length < 40) e.description = 'Describe the property in at least 40 characters.'
    if (f.addressLine.trim().length < 5) e.addressLine = 'Enter the full address.'
    if (!f.locationId) e.locationId = 'Select the area.'
    if (!f.propertyType) e.propertyType = 'Select a property type.'
    if (!f.furnishing) e.furnishing = 'Select the furnishing status.'
    if (!f.rent || Number(f.rent) < 500) e.rent = 'Enter the monthly rent.'
    if (f.deposit === '') e.deposit = 'Enter the security deposit (0 if none).'
    if (!f.availableFrom) e.availableFrom = 'Choose the date it’s available from.'
    if (total === 0) e.images = 'Add at least one photo.'
    return e
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setFormError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      setFormError('Please fix the highlighted fields.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setSaving(true)
    try {
      const body = {
        ...f,
        nearbyCollegeId: f.nearbyCollegeId || null,
        landmark: f.landmark || null,
        rent: Number(f.rent),
        deposit: Number(f.deposit),
        maintenance: f.maintenance === '' ? null : Number(f.maintenance),
        bedrooms: Number(f.bedrooms),
        bathrooms: Number(f.bathrooms),
        availableRooms: Number(f.availableRooms),
        rules: f.rules || null,
      }
      const r = await api<{ property: PropertyData; moderation: boolean }>(editing ? `/properties/${id}` : '/properties', { method: editing ? 'PUT' : 'POST', body })
      const pid = r.property.id
      if (newFiles.length) {
        setProgress(0)
        const fd = new FormData()
        for (const n of newFiles) fd.append('images', await compressImage(n.file))
        try {
          await upload(`/properties/${pid}/images`, fd, setProgress)
        } catch (err) {
          toast.error(`Listing saved, but photos failed to upload: ${(err as Error).message}`)
          navigate(`/owner/properties/${pid}/edit`, { replace: true })
          return
        }
      }
      qc.invalidateQueries({ queryKey: ['my-properties'] })
      qc.invalidateQueries({ queryKey: ['property', pid] })
      qc.invalidateQueries({ queryKey: ['owner-dashboard'] })
      toast.success(r.moderation ? 'Listing submitted. It will go live after review.' : 'Listing saved')
      navigate('/owner/properties')
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields)
      setFormError((err as Error).message)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSaving(false)
      setProgress(null)
    }
  }

  const collegeOpts = useMemo(() => (colleges.data ?? []).map((c) => ({ value: c.id, label: c.shortName ? `${c.shortName} – ${c.name}` : c.name })), [colleges.data])
  if (editing && existing.isLoading) return <Spinner />

  return (
    <div className="container-page max-w-4xl py-10">
      <PageHeader title={editing ? 'Edit property' : 'Add a property'} description={config.data?.listingModeration ? 'Listings are reviewed by the Rentora team before going live. Editing a live listing sends it back for a quick review.' : undefined} />
      {formError && <Notice tone="danger" className="mb-6">{formError}</Notice>}
      <form onSubmit={submit} className="space-y-6" noValidate>
        <Block title="The basics">
          <Input label="Property title" value={f.title} onChange={set('title')} error={errors.title} maxLength={100} placeholder="e.g. Furnished 2BHK, 10 minutes from ADYPU" required className="sm:col-span-2" />
          <Textarea label="Description" value={f.description} onChange={set('description')} error={errors.description} maxLength={4000} hint={`${f.description.length}/4000. Mention the floor, ventilation, water supply, nearby food and transport.`} required className="sm:col-span-2" />
          <Select label="Property type" value={f.propertyType} onChange={set('propertyType')} error={errors.propertyType} placeholder="Select type" options={options('propertyType')} required />
          <Select label="Furnishing" value={f.furnishing} onChange={set('furnishing')} error={errors.furnishing} placeholder="Select furnishing" options={options('furnishing')} required />
          <Input label="Bedrooms" type="number" min={0} max={20} value={f.bedrooms} onChange={set('bedrooms')} error={errors.bedrooms} required />
          <Input label="Bathrooms" type="number" min={0} max={20} value={f.bathrooms} onChange={set('bathrooms')} error={errors.bathrooms} required />
          <Input label="Rooms / beds available now" type="number" min={0} max={50} value={f.availableRooms} onChange={set('availableRooms')} error={errors.availableRooms} required />
          <div className="self-end pb-2">
            <Checkbox label="Shared accommodation" description="Students share a room or flat with others." checked={f.sharedAccommodation} onChange={(v) => setF((x) => ({ ...x, sharedAccommodation: v }))} />
          </div>
        </Block>

        <Block title="Location">
          <Input label="Full address" value={f.addressLine} onChange={set('addressLine')} error={errors.addressLine} hint="Hidden from students unless you choose to show it." required className="sm:col-span-2" />
          <Select label="Area" value={f.locationId} onChange={set('locationId')} error={errors.locationId} placeholder="Select area" options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))} required />
          <Select label="Nearby college" value={f.nearbyCollegeId} onChange={set('nearbyCollegeId')} placeholder="None" options={collegeOpts} />
          <Input label="Landmark" value={f.landmark} onChange={set('landmark')} placeholder="e.g. Opposite the main gate" maxLength={120} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <Checkbox label="Show the exact address on the listing" description="Off by default: students see only the area and landmark until they contact you." checked={f.showExactAddress} onChange={(v) => setF((x) => ({ ...x, showExactAddress: v }))} />
          </div>
        </Block>

        <Block title="Rent and availability">
          <Input label="Monthly rent (₹)" inputMode="numeric" value={f.rent} onChange={num('rent')} error={errors.rent} hint="Per room or bed, if you rent them separately." required />
          <Input label="Security deposit (₹)" inputMode="numeric" value={f.deposit} onChange={num('deposit')} error={errors.deposit} required />
          <Input label="Maintenance per month (₹)" inputMode="numeric" value={f.maintenance} onChange={num('maintenance')} error={errors.maintenance} hint="Leave empty if included." />
          <Input label="Available from" type="date" value={f.availableFrom} onChange={set('availableFrom')} error={errors.availableFrom} required />
        </Block>

        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-bold">Amenities</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {amenitiesQ.data?.amenities.map((a) => (
              <Chip key={a} active={f.amenities.includes(a)} onClick={() => setF((x) => ({ ...x, amenities: x.amenities.includes(a) ? x.amenities.filter((y) => y !== a) : [...x.amenities, a] }))}>
                {a}
              </Chip>
            ))}
          </div>
          <Textarea label="House rules" value={f.rules} onChange={set('rules')} maxLength={2000} placeholder="e.g. Gate closes at 11 pm. No smoking indoors. Guests until 9 pm." className="mt-6" />
        </section>

        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-bold">Photos</h2>
          <p className="mt-1 text-sm text-slate-soft">Up to {MAX_IMAGES} photos. JPG, PNG or WebP. Large photos are resized before upload. The first photo is the cover.</p>
          {errors.images && <p className="mt-2 text-sm text-danger" role="alert">{errors.images}</p>}
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((img, i) => (
              <li key={img.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-mist">
                <img src={img.url} alt={img.altText ?? ''} className="size-full object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-navy px-2 py-0.5 text-xs font-semibold text-white">Cover</span>}
                <div className="absolute right-2 top-2 flex gap-1">
                  {i > 0 && (
                    <button type="button" onClick={() => makeCover(img.id)} className="grid size-8 place-items-center rounded-full bg-white/95 text-navy shadow" aria-label="Make cover photo">
                      <Star className="size-4" />
                    </button>
                  )}
                  <button type="button" onClick={() => removeExisting(img.id)} className="grid size-8 place-items-center rounded-full bg-white/95 text-danger shadow" aria-label="Remove photo">
                    <X className="size-4" />
                  </button>
                </div>
              </li>
            ))}
            {newFiles.map((n, i) => (
              <li key={n.url} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-mist">
                <img src={n.url} alt={`New photo ${i + 1}`} className="size-full object-cover" />
                <span className="absolute bottom-2 left-2 rounded-full bg-amber-soft px-2 py-0.5 text-xs font-semibold text-[#8a5c06]">Not uploaded yet</span>
                <button type="button" onClick={() => {
                    URL.revokeObjectURL(n.url)
                    setNewFiles((x) => x.filter((y) => y.url !== n.url))
                  }} className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-white/95 text-danger shadow" aria-label="Remove photo">
                  <X className="size-4" />
                </button>
              </li>
            ))}
            {total < MAX_IMAGES && (
              <li>
                <button type="button" onClick={() => fileRef.current?.click()} className={cx('flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm font-semibold text-navy hover:bg-mist', errors.images ? 'border-danger' : 'border-line')}>
                  <ImagePlus className="size-6 text-slate-soft" /> Add photos
                </button>
              </li>
            )}
          </ul>
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => addFiles(e.target.files)} aria-label="Add photos" />
          {progress !== null && (
            <div className="mt-4">
              <p className="mb-1 text-sm text-slate-soft">Uploading photos… {progress}%</p>
              <div className="h-2 overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                <div className="h-full bg-teal transition-[width]" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </section>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" size="lg" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" size="lg" loading={saving}>
            {editing ? 'Save and resubmit' : 'Submit listing'}
          </Button>
        </div>
      </form>
    </div>
  )
}
