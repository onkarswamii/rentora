import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Mail, IdCard, ShieldCheck, Upload, FileCheck2 } from 'lucide-react'
import { api, upload, ApiError } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useSeo } from '../../lib/hooks'
import { Button, Input, Notice, PageHeader, Pill, Spinner, Textarea, cx } from '../../components/ui'
import { useToast } from '../../components/ui/Toast'
import { date } from '../../lib/format'
import { VerificationPill } from './Dashboard'

interface Hist {
  id: string
  method: string
  collegeEmail: string | null
  status: string
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
  hasDocument: boolean
}

export default function Verification() {
  useSeo('Student verification')
  const { refresh } = useAuth()
  const toast = useToast()
  const q = useQuery({ queryKey: ['verification'], queryFn: () => api<{ status: string; history: Hist[] }>('/verifications/me') })
  const [method, setMethod] = useState<'COLLEGE_EMAIL' | 'STUDENT_ID'>('STUDENT_ID')
  const [collegeEmail, setCollegeEmail] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<number | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (method === 'COLLEGE_EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(collegeEmail)) errs.collegeEmail = 'Enter your college-issued email address.'
    if (method === 'STUDENT_ID' && !file) errs.document = 'Upload a photo or PDF of your student ID.'
    if (file && file.size > 5 * 1024 * 1024) errs.document = 'File must be 5 MB or smaller.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const fd = new FormData()
    fd.append('method', method)
    if (method === 'COLLEGE_EMAIL') fd.append('collegeEmail', collegeEmail)
    if (idNumber) fd.append('studentIdNumber', idNumber)
    if (notes) fd.append('notes', notes)
    if (file) fd.append('document', file)
    setProgress(0)
    try {
      await upload('/verifications', fd, setProgress)
      toast.success('Verification request submitted')
      await Promise.all([q.refetch(), refresh()])
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields)
      toast.error((err as Error).message)
    } finally {
      setProgress(null)
    }
  }

  if (q.isLoading) return <Spinner />
  const status = q.data?.status ?? 'NOT_SUBMITTED'
  const canSubmit = status === 'NOT_SUBMITTED' || status === 'REJECTED'
  const last = q.data?.history[0]

  return (
    <div className="container-page max-w-3xl py-10">
      <PageHeader title="Student verification" description="A verified badge tells other students and owners that the Rentora team has confirmed you’re a student." actions={<VerificationPill status={status} />} />
      {status === 'VERIFIED' && (
        <Notice tone="success" className="mb-6">
          <ShieldCheck className="mr-1 inline size-4" /> You’re verified. The badge appears on your profile and roommate cards.
        </Notice>
      )}
      {status === 'PENDING' && <Notice tone="warn" className="mb-6">Your request is with the Rentora team. You’ll get a notification when it’s reviewed.</Notice>}
      {status === 'REJECTED' && last?.reviewNote && (
        <Notice tone="danger" className="mb-6">
          Your last request wasn’t approved: {last.reviewNote}. You can submit a new one below.
        </Notice>
      )}

      {canSubmit && (
        <form onSubmit={submit} className="card space-y-6 p-6 sm:p-8" noValidate>
          <fieldset>
            <legend className="mb-3 font-bold text-navy">Choose a method</legend>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
              {[
                { v: 'STUDENT_ID' as const, icon: IdCard, t: 'Student ID card', d: 'Upload a photo or PDF of your college ID.' },
                { v: 'COLLEGE_EMAIL' as const, icon: Mail, t: 'College email', d: 'Give the email address issued by your college.' },
              ].map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={method === o.v} onClick={() => setMethod(o.v)} className={cx('flex flex-col items-start gap-1 rounded-xl border-2 p-4 text-left', method === o.v ? 'border-teal bg-mint/50' : 'border-line hover:border-navy/25')}>
                  <o.icon className={cx('size-5', method === o.v ? 'text-teal-700' : 'text-slate-soft')} />
                  <span className="font-bold text-navy">{o.t}</span>
                  <span className="text-sm text-slate-soft">{o.d}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {method === 'COLLEGE_EMAIL' ? (
            <Input label="College email address" type="email" placeholder="name@yourcollege.edu.in" value={collegeEmail} onChange={(e) => setCollegeEmail(e.target.value)} error={errors.collegeEmail} hint="Personal addresses like Gmail can’t be accepted. A team member reviews the domain manually." required />
          ) : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="doc" className="text-sm font-semibold text-navy">
                Student ID document <span className="text-danger">*</span>
              </label>
              <label htmlFor="doc" className={cx('flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center hover:bg-mist', errors.document ? 'border-danger' : 'border-line')}>
                {file ? <FileCheck2 className="size-6 text-teal-700" /> : <Upload className="size-6 text-slate-soft" />}
                <span className="font-semibold text-navy">{file ? file.name : 'Choose a file'}</span>
                <span className="text-sm text-slate-soft">JPG, PNG, WebP or PDF, up to 5 MB</span>
              </label>
              <input id="doc" type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {errors.document && <p className="text-sm text-danger" role="alert">{errors.document}</p>}
            </div>
          )}
          <Input label="Student ID / enrolment number (optional)" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} maxLength={40} />
          <Textarea label="Anything the reviewer should know? (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          <Notice>
            Your document is stored privately. Only Rentora administrators can open it, it is never shown on your profile, and it is deleted if you delete your account.
          </Notice>
          {progress !== null && (
            <div className="h-2 overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
              <div className="h-full bg-teal transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          )}
          <Button type="submit" size="lg" loading={progress !== null}>
            Submit for review
          </Button>
        </form>
      )}

      {q.data && q.data.history.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">History</h2>
          <ul className="card mt-3 divide-y divide-line">
            {q.data.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span>
                  <span className="font-semibold text-navy">{h.method === 'STUDENT_ID' ? 'Student ID' : `College email ${h.collegeEmail ?? ''}`}</span>
                  <span className="block text-slate-soft">Submitted {date(h.createdAt)}{h.reviewNote ? `. Note: ${h.reviewNote}` : ''}</span>
                </span>
                <Pill tone={h.status === 'APPROVED' ? 'teal' : h.status === 'REJECTED' ? 'danger' : 'amber'}>{h.status === 'APPROVED' ? 'Approved' : h.status === 'REJECTED' ? 'Not approved' : 'In review'}</Pill>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
