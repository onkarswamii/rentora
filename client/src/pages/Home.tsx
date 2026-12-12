import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, UserRoundPlus, HeartHandshake, KeyRound, Sparkles, IdCard, Wallet, MapPinned, ShieldCheck, BadgeCheck, MessagesSquare, Heart, Building2, Plus, Minus } from 'lucide-react'
import { api, qs } from '../lib/api'
import { useColleges, useLocations, useSeo } from '../lib/hooks'
import { ButtonLink, Avatar, VerifiedBadge, cx } from '../components/ui'
import { PropertyCard, FACTOR_COLORS } from '../components/domain'
import type { PropertyData } from '../lib/types'
import { useAuth } from '../context/AuthContext'

const WEIGHTS = [
  { key: 'budget', label: 'Budget', weight: 30, example: 'Your ranges overlap' },
  { key: 'location', label: 'Location', weight: 25, example: 'Same preferred area, same college' },
  { key: 'lifestyle', label: 'Lifestyle', weight: 20, example: 'Sleep, food, smoking, cleanliness…' },
  { key: 'moveIn', label: 'Move-in', weight: 15, example: 'Dates within a few weeks' },
  { key: 'accommodation', label: 'Type of place', weight: 10, example: 'Flat, PG or hostel; shared or private' },
]

function MatchAnatomy() {
  return (
    <figure className="animate-rise rounded-[20px] border border-white/10 bg-navy-800/70 p-6 text-white shadow-2xl sm:p-7" style={{ animationDelay: '120ms' }}>
      <figcaption className="text-sm text-white/70">How a Rentora match score is built</figcaption>
      <p className="mt-1 text-xl font-bold">Five things that decide whether you’ll share a home well</p>
      <div className="mt-6 flex h-4 gap-1" aria-hidden>
        {WEIGHTS.map((w, i) => (
          <div key={w.key} className="animate-grow h-full rounded-full" style={{ width: `${w.weight}%`, background: FACTOR_COLORS[w.key], animationDelay: `${250 + i * 110}ms` }} />
        ))}
      </div>
      <ul className="mt-6 space-y-3.5">
        {WEIGHTS.map((w) => (
          <li key={w.key} className="flex items-start gap-3">
            <span className="mt-1.5 size-2.5 shrink-0 rounded-sm" style={{ background: FACTOR_COLORS[w.key] }} aria-hidden />
            <span className="flex-1">
              <span className="font-semibold">{w.label}</span>
              <span className="block text-sm text-white/65">{w.example}</span>
            </span>
            <span className="text-lg font-extrabold tabular-nums">{w.weight}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 border-t border-white/10 pt-4 text-sm text-white/65">
        Only answers you both gave count. Missing details lower the score instead of faking a match.
      </p>
    </figure>
  )
}

function QuickSearch() {
  const navigate = useNavigate()
  const colleges = useColleges()
  const locations = useLocations()
  const [mode, setMode] = useState<'properties' | 'roommates'>('properties')
  const [locationId, setLocationId] = useState('')
  const [collegeId, setCollegeId] = useState('')
  const [budget, setBudget] = useState('')
  const [pref, setPref] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'properties') {
      const type = pref === 'PG' ? 'PG' : pref === 'HOSTEL' ? 'HOSTEL' : pref === 'FLAT' ? 'APARTMENT,INDEPENDENT_HOUSE,SHARED_ROOM,STUDIO' : ''
      navigate(`/properties${qs({ locationId, collegeId, maxRent: budget, type })}`)
    } else {
      navigate(`/roommates${qs({ locationId, collegeId, budgetMax: budget, accommodationType: pref })}`)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-[18px] border border-line bg-white p-4 shadow-[var(--shadow-card)] sm:p-5" aria-label="Quick search">
      <div className="mb-4 inline-flex rounded-full bg-mist p-1" role="radiogroup" aria-label="Search for">
        {(['properties', 'roommates'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cx('rounded-full px-4 py-1.5 text-sm font-semibold transition-colors', mode === m ? 'bg-navy text-white' : 'text-ink/70 hover:text-navy')}
          >
            {m === 'properties' ? 'Places to rent' : 'Roommates'}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_0.9fr_auto]">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-soft">Location</span>
          <select className="field" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Any area in Pune</option>
            {locations.data?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-soft">College</span>
          <select className="field" value={collegeId} onChange={(e) => setCollegeId(e.target.value)}>
            <option value="">Any college</option>
            {colleges.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName ? `${c.shortName} – ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-soft">Monthly budget (₹)</span>
          <input className="field" inputMode="numeric" placeholder="e.g. 9000" value={budget} onChange={(e) => setBudget(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-soft">Accommodation</span>
          <select className="field" value={pref} onChange={(e) => setPref(e.target.value)}>
            <option value="">Any type</option>
            <option value="FLAT">Shared flat</option>
            <option value="PG">PG</option>
            <option value="HOSTEL">Hostel</option>
          </select>
        </label>
        <button type="submit" className="inline-flex h-[44px] items-center justify-center gap-2 self-end rounded-[10px] bg-teal px-6 font-semibold text-white hover:bg-teal-700">
          <Search className="size-4" /> Search
        </button>
      </div>
    </form>
  )
}

const FEATURES = [
  { icon: Sparkles, title: 'Smart roommate matching', body: 'A score built from budget, area, move-in date and lifestyle, with the reasons spelled out.' },
  { icon: IdCard, title: 'Student profiles', body: 'College, course, habits and a short intro. Contact details stay private.' },
  { icon: Wallet, title: 'Budget-based discovery', body: 'Filter students and rooms by what you can actually spend each month.' },
  { icon: MapPinned, title: 'Location-based discovery', body: 'Search by Pune area or by the college you need to reach every day.' },
  { icon: Building2, title: 'Reviewed listings', body: 'New properties are checked by our team before they go live.' },
  { icon: BadgeCheck, title: 'Student verification', body: 'Verify with your college email or student ID to earn a badge.' },
  { icon: MessagesSquare, title: 'Easy communication', body: 'Message connections and owners in one inbox, without sharing your number.' },
  { icon: Heart, title: 'Favourite listings', body: 'Save rooms and roommates to compare later, on any device.' },
]

const FAQS = [
  ['Is Rentora free for students?', 'Yes. Creating a profile, finding roommates, searching properties, saving and messaging are free.'],
  ['Can students from other colleges join?', 'Yes. We started with Ajeenkya DY Patil University in Lohegaon, but any student can register and pick their college.'],
  ['Who can see my phone number and email?', 'Nobody. Other users see your first name, college, course and the preferences you choose to share. You talk through Rentora messages.'],
  ['How are listings checked?', 'Every new or edited listing is reviewed by the Rentora team before it appears in search. Anyone can report a listing that looks wrong.'],
]

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <ul className="divide-y divide-line border-y border-line">
      {FAQS.map(([q, a], i) => (
        <li key={q}>
          <button className="flex w-full items-center justify-between gap-4 py-5 text-left" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
            <span className="text-lg font-bold text-navy">{q}</span>
            {open === i ? <Minus className="size-5 shrink-0 text-teal-700" /> : <Plus className="size-5 shrink-0 text-slate-soft" />}
          </button>
          {open === i && <p className="max-w-2xl pb-5 text-ink/85">{a}</p>}
        </li>
      ))}
    </ul>
  )
}

export default function Home() {
  useSeo('', 'Find compatible student roommates and affordable rooms near your college in Pune. Rentora starts in Lohegaon, near Ajeenkya DY Patil University.')
  const { user } = useAuth()
  const featured = useQuery({ queryKey: ['properties', 'featured'], queryFn: () => api<{ items: PropertyData[] }>('/properties/featured') })
  const recent = useQuery({ queryKey: ['recent-students'], queryFn: () => api<{ items: any[] }>('/roommates/recent-public') })

  return (
    <>
      <section className="relative overflow-hidden bg-navy pb-28 pt-14 text-white sm:pt-20 lg:pb-36">
        <div className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-teal/15 blur-3xl" aria-hidden />
        <div className="container-page relative grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-rise">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-sm text-white/80">
              <span className="size-1.5 rounded-full bg-teal" aria-hidden /> Now starting in Lohegaon, Pune
            </p>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-6xl lg:text-[4.1rem]">
              Find Your People.
              <br />
              Find Your Place.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/80">
              Discover compatible student roommates and affordable accommodation near your college. Your journey to the right home starts here.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={user ? '/roommates' : '/register'} size="lg">
                Find a Roommate
              </ButtonLink>
              <ButtonLink to="/properties" size="lg" variant="secondary" className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:border-white/40">
                Explore Properties
              </ButtonLink>
            </div>
          </div>
          <MatchAnatomy />
        </div>
      </section>

      <div className="container-page relative z-10 -mt-16 lg:-mt-20">
        <QuickSearch />
      </div>

      <section className="container-page py-20" aria-labelledby="how">
        <h2 id="how" className="text-3xl font-extrabold sm:text-4xl">
          How Rentora works
        </h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3">
          {[
            { icon: UserRoundPlus, t: 'Create your profile', b: 'Tell us about your college, budget, preferences and lifestyle.' },
            { icon: HeartHandshake, t: 'Find your match', b: 'Discover compatible students and suitable properties, ranked for you.' },
            { icon: KeyRound, t: 'Connect and move in', b: 'Message potential roommates, contact owners and choose your place together.' },
          ].map((s, i) => (
            <li key={s.t} className="relative">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-mint text-teal-800">
                  <s.icon className="size-5" aria-hidden />
                </span>
                <span className="text-sm font-bold text-slate-soft">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-xl font-bold">{s.t}</h3>
              <p className="mt-2 max-w-sm text-ink/80">{s.b}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-white py-20" aria-labelledby="features">
        <div className="container-page">
          <div className="max-w-2xl">
            <h2 id="features" className="text-3xl font-extrabold sm:text-4xl">
              Everything you need to find the right roommate first
            </h2>
            <p className="mt-3 text-lg text-slate-soft">Then find the right home together.</p>
          </div>
          <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <f.icon className="size-6 text-teal-700" aria-hidden />
                <h3 className="mt-3 text-base font-bold">{f.title}</h3>
                <p className="mt-1.5 text-[15px] text-ink/75">{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-20" aria-labelledby="featured">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="featured" className="text-3xl font-extrabold sm:text-4xl">
              Places to rent
            </h2>
            <p className="mt-2 text-slate-soft">The latest listings approved by our team.</p>
          </div>
          <ButtonLink to="/properties" variant="secondary">
            See all properties
          </ButtonLink>
        </div>
        <div className="mt-8">
          {featured.isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="aspect-[4/5] animate-pulse rounded-[16px] bg-white" />
              ))}
            </div>
          ) : featured.data?.items.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.data.items.map((p) => (
                <PropertyCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-4 rounded-[16px] border border-dashed border-line bg-white p-8 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-lg font-bold text-navy">No listings are live yet</p>
                <p className="text-slate-soft">We’re onboarding owners around Lohegaon. Own a flat or PG near campus?</p>
              </div>
              <ButtonLink to="/register?role=owner">List your property</ButtonLink>
            </div>
          )}
        </div>
      </section>

      {recent.data && recent.data.items.length > 0 && (
        <section className="container-page pb-20" aria-labelledby="joined">
          <h2 id="joined" className="text-2xl font-extrabold">
            Recently joined
          </h2>
          <p className="mt-1 text-slate-soft">Students who chose to appear here. Sign in to see full profiles.</p>
          <ul className="mt-6 flex flex-wrap gap-3">
            {recent.data.items.map((s) => (
              <li key={s.userId} className="flex items-center gap-3 rounded-full border border-line bg-white py-1.5 pl-1.5 pr-4">
                <Avatar src={s.photoUrl} name={s.displayName} size={36} />
                <span className="text-sm">
                  <span className="flex items-center gap-1.5 font-bold text-navy">
                    {s.displayName} {s.verified && <VerifiedBadge label="" className="px-1" />}
                  </span>
                  <span className="text-slate-soft">{[s.college, s.preferredLocation].filter(Boolean).join(', ')}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-mint/60 py-20" aria-labelledby="why">
        <div className="container-page grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 id="why" className="text-3xl font-extrabold sm:text-4xl">
              Why choose Rentora?
            </h2>
            <p className="mt-4 max-w-md text-lg text-ink/80">
              Most students find rooms through WhatsApp forwards, brokers and word of mouth. Rentora puts the people and the places in one place, with safety built in.
            </p>
          </div>
          <div className="overflow-x-auto rounded-[16px] border border-[#cbe9e0] bg-white">
            <table className="w-full min-w-[480px] text-left text-[15px]">
              <caption className="sr-only">Comparison of informal groups and Rentora</caption>
              <thead>
                <tr className="border-b border-line text-sm text-slate-soft">
                  <th scope="col" className="px-5 py-3 font-semibold"></th>
                  <th scope="col" className="px-5 py-3 font-semibold">Groups and brokers</th>
                  <th scope="col" className="px-5 py-3 font-semibold text-teal-800">Rentora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ['Who else is looking', 'Hard to tell', 'Browse student profiles'],
                  ['Compatibility', 'Guesswork', 'Explained match estimate'],
                  ['Your phone number', 'Shared with everyone', 'Kept private'],
                  ['Listing checks', 'None', 'Reviewed before going live'],
                  ['Reporting problems', 'No one to tell', 'Report any user or listing'],
                ].map(([k, a, b]) => (
                  <tr key={k}>
                    <th scope="row" className="px-5 py-3.5 font-semibold text-navy">
                      {k}
                    </th>
                    <td className="px-5 py-3.5 text-slate-soft">{a}</td>
                    <td className="px-5 py-3.5 font-semibold text-ink">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="container-page grid gap-12 py-20 lg:grid-cols-[0.8fr_1.2fr]" aria-labelledby="faq">
        <div>
          <h2 id="faq" className="text-3xl font-extrabold sm:text-4xl">
            Questions, answered
          </h2>
          <p className="mt-3 text-slate-soft">
            More in the <Link to="/faq" className="font-semibold text-teal-700 underline">full FAQ</Link>.
          </p>
        </div>
        <Faq />
      </section>

      <section className="container-page pb-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[20px] bg-navy px-8 py-10 text-white sm:flex-row sm:items-center sm:px-12">
          <div>
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">Find the right roommate first.</h2>
            <p className="mt-2 text-white/75">Find the right home together. It takes about three minutes to set up a profile.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/register" size="lg">
              Create a student profile
            </ButtonLink>
            <ButtonLink to="/register?role=owner" size="lg" variant="secondary" className="border-white/25 bg-transparent text-white hover:bg-white/10">
              <ShieldCheck className="size-4" /> I’m a property owner
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  )
}
