import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, GraduationCap, Building2, CheckCircle2 } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useColleges, useLocations, useSeo, useAppConfig } from '../lib/hooks'
import { Button, Checkbox, Input, Notice, Select, cx } from '../components/ui'
import { useToast } from '../components/ui/Toast'
import { LogoMark } from '../components/layout/Logo'
import { dashboardPath } from '../components/layout/Navbar'
import { options } from '../lib/format'
import type { Me } from '../lib/types'

function AuthFrame({ title, subtitle, children, wide }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex flex-1 justify-center px-4 py-12 sm:py-16">
      <div className={cx('w-full', wide ? 'max-w-2xl' : 'max-w-md')}>
        <div className="mb-6 flex flex-col items-start gap-4">
          <LogoMark size={36} />
          <div>
            <h1 className="text-3xl font-extrabold">{title}</h1>
            {subtitle && <p className="mt-1.5 text-slate-soft">{subtitle}</p>}
          </div>
        </div>
        <div className="card p-6 sm:p-8">{children}</div>
      </div>
    </div>
  )
}

function PasswordInput({ label, value, onChange, error, autoComplete, hint, id }: { label: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string; hint?: ReactNode; id: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-navy">
        {label} <span className="text-danger">*</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="field pr-11"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          required
        />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-soft hover:text-navy" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : (
        hint && <div className="text-sm text-slate-soft">{hint}</div>
      )}
    </div>
  )
}

const pwChecks = (p: string) => [
  { ok: p.length >= 8, t: '8+ characters' },
  { ok: /[A-Z]/.test(p), t: 'Uppercase letter' },
  { ok: /[a-z]/.test(p), t: 'Lowercase letter' },
  { ok: /\d/.test(p), t: 'Number' },
]

function PasswordHints({ value }: { value: string }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {pwChecks(value).map((c) => (
        <li key={c.t} className={cx('flex items-center gap-1', c.ok ? 'text-teal-700' : 'text-slate-soft')}>
          <CheckCircle2 className={cx('size-3.5', !c.ok && 'opacity-40')} aria-hidden /> {c.t}
        </li>
      ))}
    </ul>
  )
}

export function Login() {
  useSeo('Log in')
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!email || !password) return setError('Enter your email and password.')
    setLoading(true)
    try {
      const { user } = await api<{ user: Me }>('/auth/login', { body: { email, password, remember } })
      setUser(user)
      const next = params.get('next')
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : dashboardPath(user.role), { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame title="Welcome back" subtitle={<>New to Rentora? <Link to="/register" className="font-semibold text-teal-700 underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}
        <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordInput id="login-pw" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="flex items-center justify-between gap-3">
          <Checkbox label="Keep me logged in" checked={remember} onChange={setRemember} />
          <Link to="/forgot-password" className="text-sm font-semibold text-teal-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Log in
        </Button>
      </form>
    </AuthFrame>
  )
}

type Errors = Record<string, string>

export function Register() {
  useSeo('Create your account', 'Join Rentora to find compatible student roommates and affordable rooms near your college in Pune.')
  const [params] = useSearchParams()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const colleges = useColleges()
  const locations = useLocations()
  const [role, setRole] = useState<'STUDENT' | 'OWNER'>(params.get('role') === 'owner' ? 'OWNER' : 'STUDENT')
  const [f, setF] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    collegeId: '',
    collegeOther: '',
    course: '',
    yearOfStudy: '',
    gender: '',
    currentLocation: '',
    preferredLocationId: '',
    ownerType: 'INDIVIDUAL',
  })
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))
  const OTHER = '__other'

  const validate = (): Errors => {
    const e: Errors = {}
    if (f.fullName.trim().length < 2) e.fullName = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address.'
    if (!/^(\+91)?[6-9]\d{9}$/.test(f.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit Indian mobile number.'
    if (!pwChecks(f.password).every((c) => c.ok)) e.password = 'Use 8+ characters with an uppercase letter, a lowercase letter and a number.'
    if (f.password !== f.confirmPassword) e.confirmPassword = 'Passwords do not match.'
    if (role === 'STUDENT') {
      if (!f.collegeId) e.collegeId = 'Select your college.'
      if (f.collegeId === OTHER && f.collegeOther.trim().length < 3) e.collegeOther = 'Enter your college name.'
      if (!f.course.trim()) e.course = 'Enter your course.'
      if (!f.yearOfStudy) e.yearOfStudy = 'Select your year of study.'
      if (!f.currentLocation.trim()) e.currentLocation = 'Enter where you live now.'
      if (!f.preferredLocationId) e.preferredLocationId = 'Select where you want to live.'
    }
    if (!agree) e.acceptTerms = 'You must accept the terms and privacy policy.'
    return e
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setFormError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      setFormError('Please fix the highlighted fields.')
      return
    }
    setLoading(true)
    try {
      const body: Record<string, unknown> = {
        role,
        fullName: f.fullName,
        email: f.email,
        phone: f.phone,
        password: f.password,
        confirmPassword: f.confirmPassword,
        acceptTerms: true,
      }
      if (role === 'STUDENT') {
        Object.assign(body, {
          collegeId: f.collegeId === OTHER ? null : f.collegeId,
          collegeOther: f.collegeId === OTHER ? f.collegeOther : null,
          course: f.course,
          yearOfStudy: Number(f.yearOfStudy),
          gender: f.gender || null,
          currentLocation: f.currentLocation,
          preferredLocationId: f.preferredLocationId,
        })
      } else body.ownerType = f.ownerType
      const r = await api<{ user: Me; emailVerification: string; devVerificationLink?: string }>('/auth/register', { body })
      setUser(r.user)
      toast.success('Welcome to Rentora! Your account is ready.')
      if (r.devVerificationLink) console.info('[dev] Email verification link:', r.devVerificationLink)
      navigate(role === 'STUDENT' ? '/profile?welcome=1' : '/owner?welcome=1', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields)
        setFormError(err.message)
      } else setFormError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame wide title="Create your account" subtitle={<>Already have one? <Link to="/login" className="font-semibold text-teal-700 underline">Log in</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-6">
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
          {[
            { v: 'STUDENT' as const, icon: GraduationCap, t: 'I’m a student', d: 'Find roommates and rooms' },
            { v: 'OWNER' as const, icon: Building2, t: 'I’m a property owner', d: 'List flats, PGs and rooms' },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={role === o.v}
              onClick={() => setRole(o.v)}
              className={cx('flex flex-col items-start gap-1 rounded-xl border-2 p-4 text-left transition-colors', role === o.v ? 'border-teal bg-mint/50' : 'border-line hover:border-navy/25')}
            >
              <o.icon className={cx('size-5', role === o.v ? 'text-teal-700' : 'text-slate-soft')} />
              <span className="font-bold text-navy">{o.t}</span>
              <span className="text-sm text-slate-soft">{o.d}</span>
            </button>
          ))}
        </div>

        {formError && <Notice tone="danger">{formError}</Notice>}

        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Full name" autoComplete="name" value={f.fullName} onChange={set('fullName')} error={errors.fullName} required className="sm:col-span-2" />
          <Input label="Email address" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} required />
          <Input label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" value={f.phone} onChange={set('phone')} error={errors.phone} hint="Never shown to other users." required />
          <PasswordInput id="reg-pw" label="Password" value={f.password} onChange={(v) => setF((s) => ({ ...s, password: v }))} error={errors.password} autoComplete="new-password" hint={<PasswordHints value={f.password} />} />
          <PasswordInput id="reg-pw2" label="Confirm password" value={f.confirmPassword} onChange={(v) => setF((s) => ({ ...s, confirmPassword: v }))} error={errors.confirmPassword} autoComplete="new-password" />
        </div>

        {role === 'STUDENT' ? (
          <fieldset className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
            <legend className="mb-4 text-lg font-bold text-navy">About your studies</legend>
            <Select
              label="College / university"
              required
              value={f.collegeId}
              onChange={set('collegeId')}
              error={errors.collegeId}
              placeholder="Select your college"
              options={[...(colleges.data ?? []).map((c) => ({ value: c.id, label: c.shortName ? `${c.name} (${c.shortName})` : c.name })), { value: OTHER, label: 'My college isn’t listed' }]}
              className="sm:col-span-2"
            />
            {f.collegeId === OTHER && <Input label="College name" value={f.collegeOther} onChange={set('collegeOther')} error={errors.collegeOther} required className="sm:col-span-2" />}
            <Input label="Course" placeholder="e.g. B.Tech Computer Science" value={f.course} onChange={set('course')} error={errors.course} required />
            <Select
              label="Year of study"
              required
              value={f.yearOfStudy}
              onChange={set('yearOfStudy')}
              error={errors.yearOfStudy}
              placeholder="Select year"
              options={[1, 2, 3, 4, 5, 6].map((y) => ({ value: String(y), label: `Year ${y}` }))}
            />
            <Input label="Where do you live now?" placeholder="City or area" value={f.currentLocation} onChange={set('currentLocation')} error={errors.currentLocation} required />
            <Select
              label="Where do you want to live?"
              required
              value={f.preferredLocationId}
              onChange={set('preferredLocationId')}
              error={errors.preferredLocationId}
              placeholder="Select an area in Pune"
              options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
            />
            <Select
              label="Gender (optional)"
              value={f.gender}
              onChange={set('gender')}
              placeholder="Prefer not to answer"
              options={options('gender')}
              hint="Private by default. It is never used to calculate match scores."
              className="sm:col-span-2"
            />
          </fieldset>
        ) : (
          <fieldset className="border-t border-line pt-6">
            <legend className="mb-4 text-lg font-bold text-navy">About you</legend>
            <Select label="You are a…" value={f.ownerType} onChange={set('ownerType')} options={options('ownerType')} />
          </fieldset>
        )}

        <div>
          <Checkbox
            checked={agree}
            onChange={setAgree}
            label={
              <>
                I agree to the{' '}
                <Link to="/terms" target="_blank" className="text-teal-700 underline">
                  Terms and Conditions
                </Link>{' '}
                and{' '}
                <Link to="/privacy" target="_blank" className="text-teal-700 underline">
                  Privacy Policy
                </Link>
                , and to Rentora storing my details to run my account.
              </>
            }
          />
          {errors.acceptTerms && (
            <p className="mt-1 text-sm text-danger" role="alert">
              {errors.acceptTerms}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Create account
        </Button>
      </form>
    </AuthFrame>
  )
}

export function ForgotPassword() {
  useSeo('Reset your password')
  const config = useAppConfig()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<{ done: boolean; delivery?: string; devLink?: string }>({ done: false })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const r = await api<{ emailDelivery: string; devResetLink?: string }>('/auth/forgot-password', { body: { email } })
      setState({ done: true, delivery: r.emailDelivery, devLink: r.devResetLink })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthFrame title="Forgot your password?" subtitle="Enter your account email and we’ll send a reset link.">
      {state.done ? (
        <div className="space-y-4">
          {state.delivery === 'not_configured' ? (
            <Notice tone="warn">
              Password reset emails aren’t switched on yet because the email service isn’t configured. Use the <Link to="/contact" className="underline">contact form</Link> and the team will help you get back in.
            </Notice>
          ) : (
            <Notice tone="success">If an account exists for {email}, a reset link is on its way. It expires in one hour.</Notice>
          )}
          {state.devLink && (
            <Notice>
              Development only: <a href={state.devLink} className="break-all font-semibold text-teal-700 underline">open reset link</a>
            </Notice>
          )}
          <Link to="/login" className="font-semibold text-teal-700 underline">
            Back to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          {config.data && !config.data.emailConfigured && <Notice tone="warn">Email delivery is not configured on this server yet, so reset links can’t be emailed.</Notice>}
          {error && <Notice tone="danger">{error}</Notice>}
          <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthFrame>
  )
}

export function ResetPassword() {
  useSeo('Choose a new password')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const toast = useToast()
  const { setUser } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!pwChecks(pw).every((c) => c.ok)) return setErrors({ password: 'Use 8+ characters with an uppercase letter, a lowercase letter and a number.' })
    if (pw !== pw2) return setErrors({ confirmPassword: 'Passwords do not match.' })
    setErrors({})
    setLoading(true)
    try {
      await api('/auth/reset-password', { body: { token, password: pw, confirmPassword: pw2 } })
      setUser(null)
      toast.success('Password updated. Log in with your new password.')
      navigate('/login', { replace: true })
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError) setErrors(err.fields)
    } finally {
      setLoading(false)
    }
  }
  if (!token)
    return (
      <AuthFrame title="Reset link missing">
        <p className="text-slate-soft">This page needs the link from your reset email.</p>
        <Link to="/forgot-password" className="mt-4 inline-block font-semibold text-teal-700 underline">
          Request a new link
        </Link>
      </AuthFrame>
    )
  return (
    <AuthFrame title="Choose a new password" subtitle="You’ll be signed out of other devices.">
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice tone="danger">{error}</Notice>}
        <PasswordInput id="rp1" label="New password" value={pw} onChange={setPw} autoComplete="new-password" error={errors.password} hint={<PasswordHints value={pw} />} />
        <PasswordInput id="rp2" label="Confirm new password" value={pw2} onChange={setPw2} autoComplete="new-password" error={errors.confirmPassword} />
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Update password
        </Button>
      </form>
    </AuthFrame>
  )
}

export function VerifyEmail() {
  useSeo('Verify your email')
  const [params] = useSearchParams()
  const { refresh } = useAuth()
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const token = params.get('token')
    if (!token) {
      setState('error')
      setMsg('This link is incomplete.')
      return
    }
    api('/auth/verify-email', { body: { token } })
      .then(() => {
        setState('ok')
        refresh()
      })
      .catch((e: Error) => {
        setState('error')
        setMsg(e.message)
      })
  }, [params, refresh])
  return (
    <AuthFrame title="Email verification">
      {state === 'loading' && <p className="text-slate-soft">Checking your link…</p>}
      {state === 'ok' && <Notice tone="success">Your email address is verified.</Notice>}
      {state === 'error' && <Notice tone="danger">{msg}</Notice>}
      <Link to="/" className="mt-4 inline-block font-semibold text-teal-700 underline">
        Go to Rentora
      </Link>
    </AuthFrame>
  )
}
