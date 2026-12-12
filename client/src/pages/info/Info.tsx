import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, Minus, Check } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { useAuth } from '../../context/AuthContext'
import { Button, ButtonLink, Input, Notice, Pill, Select, Textarea } from '../../components/ui'
import { inr } from '../../lib/format'

function Page({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="container-page max-w-4xl py-14">
      <h1 className="text-4xl font-extrabold sm:text-5xl">{title}</h1>
      {intro && <p className="mt-4 max-w-2xl text-lg text-ink/80">{intro}</p>}
      <div className="mt-10">{children}</div>
    </div>
  )
}

export function About() {
  useSeo('About Rentora', 'Rentora is a student-first roommate matching and rental discovery platform, starting in Lohegaon, Pune.')
  return (
    <Page title="Find Your People. Find Your Place." intro="Rentora is a student-first platform for finding compatible roommates and affordable accommodation near college.">
      <div className="space-y-12 text-[17px] leading-relaxed">
        <section>
          <h2 className="text-2xl font-extrabold">Why we started Rentora</h2>
          <p className="mt-3 max-w-[68ch] text-ink/85">
            When students move to a new city for college, finding a place usually means scrolling through WhatsApp forwards, calling brokers and asking seniors. Even when a flat turns up, the harder question is who to share it with. Many students don’t know who else is looking, whether budgets line up, or whether a listing is genuine.
          </p>
          <p className="mt-3 max-w-[68ch] text-ink/85">
            Before building anything, we talked informally with more than 30 students, mostly at Ajeenkya DY Patil University and a few from nearby colleges, about how they found accommodation. Those conversations shaped what Rentora does first: help you find the right roommate, then the right home together.
          </p>
        </section>
        <section>
          <h2 className="text-2xl font-extrabold">What we’re working on</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              ['Finding compatible roommates', 'A transparent match estimate based on budget, area, move-in date and lifestyle.'],
              ['Affordable places near college', 'Search by area, college and budget instead of scrolling through groups.'],
              ['Trust', 'Listings are reviewed before going live, students can verify with their college, and anyone can report a problem.'],
              ['Privacy', 'Phone numbers and email addresses stay private. You talk through Rentora until you choose otherwise.'],
            ].map(([t, b]) => (
              <li key={t} className="rounded-[16px] border border-line bg-white p-5">
                <p className="font-bold text-navy">{t}</p>
                <p className="mt-1 text-[15px] text-ink/80">{b}</p>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-2xl font-extrabold">Student-first, starting in Lohegaon</h2>
          <p className="mt-3 max-w-[68ch] text-ink/85">
            We’re launching around Lohegaon and the ADYPU community first, so we can work closely with students and local owners and get the details right. Students from any college can join, and we’ll add more Pune colleges and areas as the community grows.
          </p>
        </section>
        <section>
          <h2 className="text-2xl font-extrabold">The team</h2>
          <p className="mt-2 text-ink/80">Rentora is an early-stage startup built by three students.</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              ['Onkar Swami', 'Business strategy, market research, planning and coordination'],
              ['Suraj Patil', 'Website development and technology'],
              ['Om Ashish', 'Marketing, promotion and student outreach'],
            ].map(([n, r]) => (
              <li key={n} className="rounded-[16px] border border-line bg-white p-5">
                <p className="text-lg font-bold text-navy">{n}</p>
                <p className="mt-1 text-[15px] text-ink/75">{r}</p>
              </li>
            ))}
          </ul>
        </section>
        <div className="flex flex-wrap gap-3">
          <ButtonLink to="/register" size="lg">Create a profile</ButtonLink>
          <ButtonLink to="/how-it-works" size="lg" variant="secondary">See how it works</ButtonLink>
        </div>
      </div>
    </Page>
  )
}

function Steps({ items }: { items: [string, string][] }) {
  return (
    <ol className="relative space-y-6 border-l-2 border-mint pl-8">
      {items.map(([t, b], i) => (
        <li key={t} className="relative">
          <span className="absolute -left-[45px] grid size-8 place-items-center rounded-full bg-navy text-sm font-bold text-white">{i + 1}</span>
          <p className="text-lg font-bold text-navy">{t}</p>
          <p className="mt-1 max-w-[62ch] text-ink/80">{b}</p>
        </li>
      ))}
    </ol>
  )
}

export function HowItWorks() {
  useSeo('How Rentora works', 'How students find roommates and rooms on Rentora, and how property owners list accommodation.')
  return (
    <Page title="How Rentora works" intro="Two sides, one goal: students find the right people and the right place, and owners find reliable student tenants.">
      <section aria-labelledby="students">
        <h2 id="students" className="mb-6 text-2xl font-extrabold">For students</h2>
        <Steps
          items={[
            ['Create a student account', 'Sign up with your email and pick your college. It’s free.'],
            ['Complete your profile', 'Add a photo, your course and a short introduction about yourself.'],
            ['Set your budget and preferences', 'Monthly budget, preferred area, move-in date and lifestyle habits like sleep schedule, food and cleanliness.'],
            ['Discover compatible roommates', 'See students ranked by a compatibility estimate, with the reasons for each score.'],
            ['Explore property listings', 'Filter reviewed listings by area, college, rent, furnishing and move-in date.'],
            ['Connect with potential roommates', 'Send a connection request. Once it’s accepted, you can message each other.'],
            ['Contact owners', 'Send an enquiry from any listing. The conversation stays in your Rentora inbox.'],
            ['Find accommodation that suits you', 'Visit together, agree terms with the owner, and move in. Read our safety tips before paying anything.'],
          ]}
        />
      </section>
      <section id="owners" aria-labelledby="owners-h" className="mt-16 scroll-mt-24">
        <h2 id="owners-h" className="mb-6 text-2xl font-extrabold">For property owners</h2>
        <Steps
          items={[
            ['Register as an owner', 'Choose “I’m a property owner” when you sign up.'],
            ['Create your profile', 'Add a display name and photo. Your phone and email stay private.'],
            ['Add a property', 'Photos, rent, deposit, rooms, amenities, rules and the date it’s available.'],
            ['Submit it for review', 'The Rentora team checks new and edited listings before students can see them.'],
            ['Receive enquiries', 'You get a notification when a student contacts you.'],
            ['Talk to interested students', 'Reply from your inbox and arrange visits.'],
            ['Update availability', 'Mark the listing as paused or rented so students only see what’s available.'],
          ]}
        />
      </section>
      <div className="mt-14 flex flex-wrap gap-3">
        <ButtonLink to="/register" size="lg">I’m a student</ButtonLink>
        <ButtonLink to="/register?role=owner" size="lg" variant="secondary">I’m a property owner</ButtonLink>
      </div>
    </Page>
  )
}

const FAQ_ITEMS: [string, ReactNode][] = [
  ['What is Rentora?', 'Rentora is a platform that helps college students find compatible roommates and accommodation near their college. We’re starting in Lohegaon, Pune.'],
  ['Who can register?', 'College students looking for roommates or accommodation, and property owners, brokers and PG operators who want to rent to students. Administrator accounts can’t be created through sign-up.'],
  ['Can students from different colleges use Rentora?', 'Yes. Pick your college when you register, or choose “My college isn’t listed” and type its name.'],
  [
    'How does roommate matching work?',
    'Each match gets a score from 0 to 100 built from five factors: budget (30%), location and college (25%), lifestyle (20%), move-in date (15%) and type of accommodation (10%). Only answers you both gave are compared; missing answers lower the score rather than counting as a match. Gender and other sensitive details are never used. The score is an estimate to help you decide who to talk to, not a guarantee.',
  ],
  ['Is Rentora free for students?', 'Yes. Profiles, roommate discovery, property search, saving and messaging are free. Paid plans for owners may be added later; no payments are active today.'],
  ['How can I post a property?', <>Create an owner account, then choose “Add a property” on your dashboard. New listings go live after a review by the Rentora team. <Link to="/register?role=owner" className="underline">Register as an owner</Link>.</>],
  ['How does student verification work?', 'Open Verification from your account menu and submit either your college-issued email address or a photo of your student ID. A Rentora administrator reviews it. If approved, a verified badge appears on your profile. Documents are stored privately and only administrators can see them.'],
  ['Can I save properties?', 'Yes. Tap the heart on any listing or student profile. Saved items are stored in your account and appear under Saved.'],
  ['How can I contact a potential roommate?', 'Send a connection request from their card or profile. When they accept, a conversation opens in Messages. You can’t message someone who hasn’t accepted.'],
  ['How do I report a suspicious listing?', 'Open the listing and choose “Report listing”. To report a person or a message, use Report on their profile or in the conversation menu. Reports are confidential.'],
  ['How can I delete my account?', 'Go to Account settings and choose “Delete my account”. Your profile, photos, saved items and verification documents are erased and your listings are removed.'],
]

export function FAQ() {
  useSeo('Frequently asked questions')
  const [open, setOpen] = useState<number | null>(null)
  return (
    <Page title="Frequently asked questions" intro={<>Can’t find what you need? <Link to="/contact" className="font-semibold text-teal-700 underline">Contact us</Link>.</>}>
      <ul className="divide-y divide-line border-y border-line">
        {FAQ_ITEMS.map(([q, a], i) => (
          <li key={q}>
            <button className="flex w-full items-center justify-between gap-4 py-5 text-left" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              <span className="text-lg font-bold text-navy">{q}</span>
              {open === i ? <Minus className="size-5 shrink-0 text-teal-700" /> : <Plus className="size-5 shrink-0 text-slate-soft" />}
            </button>
            {open === i && <div className="max-w-[68ch] pb-5 text-ink/85">{a}</div>}
          </li>
        ))}
      </ul>
    </Page>
  )
}

export function Contact() {
  useSeo('Contact and support')
  const { user } = useAuth()
  const [f, setF] = useState({ name: user?.fullName ?? '', email: user?.email ?? '', subject: '', message: '', category: 'GENERAL' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    const v: Record<string, string> = {}
    if (f.name.trim().length < 2) v.name = 'Enter your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) v.email = 'Enter a valid email address.'
    if (f.subject.trim().length < 3) v.subject = 'Enter a subject.'
    if (f.message.trim().length < 10) v.message = 'Message should be at least 10 characters.'
    setErrors(v)
    if (Object.keys(v).length) return
    setState('sending')
    try {
      await api('/contact', { body: f })
      setState('sent')
    } catch (e2) {
      if (e2 instanceof ApiError) setErrors(e2.fields)
      setErr((e2 as Error).message)
      setState('idle')
    }
  }
  return (
    <Page title="Contact and support" intro="Questions, feedback or a problem with the site? Send us a message and the team will reply by email.">
      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        {state === 'sent' ? (
          <Notice tone="success" className="self-start text-base">
            <Check className="mr-1 inline size-4" /> Message received. We’ll reply to {f.email}.
          </Notice>
        ) : (
          <form onSubmit={submit} className="card space-y-5 p-6 sm:p-8" noValidate>
            {err && <Notice tone="danger">{err}</Notice>}
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Name" value={f.name} onChange={set('name')} error={errors.name} required autoComplete="name" />
              <Input label="Email" type="email" value={f.email} onChange={set('email')} error={errors.email} required autoComplete="email" />
            </div>
            <Select
              label="What is this about?"
              value={f.category}
              onChange={set('category')}
              options={[
                { value: 'GENERAL', label: 'General question' },
                { value: 'PROBLEM', label: 'Report a problem with the website' },
                { value: 'LISTING', label: 'A listing' },
                { value: 'ACCOUNT', label: 'My account' },
                { value: 'SAFETY', label: 'Safety concern' },
              ]}
            />
            <Input label="Subject" value={f.subject} onChange={set('subject')} error={errors.subject} required maxLength={150} />
            <Textarea label="Message" value={f.message} onChange={set('message')} error={errors.message} required maxLength={4000} />
            <Button type="submit" size="lg" loading={state === 'sending'}>
              Send message
            </Button>
          </form>
        )}
        <aside className="space-y-6">
          <div>
            <h2 className="text-lg font-bold">Report a user or listing</h2>
            <p className="mt-1 text-ink/80">The fastest way is the Report button on the profile, listing or message. It sends the details straight to our moderators.</p>
          </div>
          <div>
            <h2 className="text-lg font-bold">In an emergency</h2>
            <p className="mt-1 text-ink/80">If you feel unsafe, contact local police on 112 first, then let us know.</p>
          </div>
          <div>
            <h2 className="text-lg font-bold">Common questions</h2>
            <ul className="mt-2 space-y-1.5 text-[15px]">
              <li><Link className="text-teal-700 underline" to="/faq">How does verification work?</Link></li>
              <li><Link className="text-teal-700 underline" to="/faq">How do I delete my account?</Link></li>
              <li><Link className="text-teal-700 underline" to="/forgot-password">I forgot my password</Link></li>
              <li><Link className="text-teal-700 underline" to="/safety">Safety guidelines</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </Page>
  )
}

export function Pricing() {
  useSeo('Plans')
  const q = useQuery({ queryKey: ['plans'], queryFn: () => api<{ items: any[]; paymentsActive: boolean }>('/meta/plans') })
  return (
    <Page title="Plans" intro="Rentora is free for students. Owner plans are planned for the future, but no payments are active and nothing can be charged today.">
      <Notice tone="warn" className="mb-8">Payments are not active. Plans marked “planned” show proposed pricing that may change.</Notice>
      <div className="grid gap-5 md:grid-cols-2">
        {['STUDENT', 'OWNER'].map((aud) => (
          <section key={aud}>
            <h2 className="mb-3 text-xl font-bold">{aud === 'STUDENT' ? 'For students' : 'For property owners'}</h2>
            <ul className="space-y-3">
              {q.data?.items
                .filter((p) => p.audience === aud)
                .map((p) => (
                  <li key={p.id} className="card p-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-bold text-navy">{p.name}</p>
                      {p.isActive ? <Pill tone="teal">Available now</Pill> : <Pill>Planned</Pill>}
                    </div>
                    <p className="mt-1 text-2xl font-extrabold text-navy">
                      {p.pricePaise === 0 ? 'Free' : inr(p.pricePaise / 100)}
                      {p.pricePaise > 0 && <span className="text-sm font-medium text-slate-soft">{p.interval === 'month' ? '/month' : ' one-time'}</span>}
                    </p>
                    <ul className="mt-3 space-y-1 text-sm">
                      {p.features.map((f: string) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check className="size-4 text-teal-700" /> {f}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  )
}

export function NotFound() {
  useSeo('Page not found')
  return (
    <div className="container-page flex flex-1 flex-col items-start justify-center gap-4 py-24">
      <p className="text-sm font-bold text-teal-700">404</p>
      <h1 className="text-4xl font-extrabold">This page doesn’t exist</h1>
      <p className="text-slate-soft">The link may be old, or the listing may have been removed.</p>
      <div className="flex gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/properties" variant="secondary">Browse properties</ButtonLink>
      </div>
    </div>
  )
}
