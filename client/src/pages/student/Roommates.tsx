import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Search, Users, Lock } from 'lucide-react'
import { api, qs } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useColleges, useLocations, useSeo } from '../../lib/hooks'
import { ButtonLink, EmptyState, ErrorState, Notice, Pagination, Spinner } from '../../components/ui'
import { StudentCard } from '../../components/domain'
import { FilterPanel, FilterGroup, Chip, useUrlFilters } from '../../components/FilterPanel'
import { options } from '../../lib/format'
import type { Paged, StudentCardData } from '../../lib/types'

const KEYS = ['collegeId', 'locationId', 'budgetMin', 'budgetMax', 'moveInFrom', 'moveInTo', 'accommodationType', 'roomSharing', 'verifiedOnly', 'nonSmoker', 'food', 'sleepSchedule', 'minCleanliness', 'q']

function Gate() {
  return (
    <div className="container-page py-16">
      <div className="mx-auto max-w-xl text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-mint text-teal-800">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-5 text-3xl font-extrabold">Find roommates who fit your life</h1>
        <p className="mt-3 text-lg text-slate-soft">
          To protect students’ privacy, roommate profiles are only visible to signed-in students. Create a free profile to see your matches, ranked by budget, area, move-in date and lifestyle.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink to="/register" size="lg">
            Create a student profile
          </ButtonLink>
          <ButtonLink to="/login?next=/roommates" size="lg" variant="secondary">
            Log in
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}

export default function Roommates() {
  useSeo('Find roommates', 'Discover compatible student roommates near your college in Pune, ranked by budget, location, move-in date and lifestyle.')
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  if (!user) return <Gate />
  if (user.role !== 'STUDENT')
    return (
      <div className="container-page py-16">
        <Notice>Roommate discovery is available to student accounts. {user.role === 'OWNER' && <>You can manage enquiries from your <Link to="/owner" className="underline">owner dashboard</Link>.</>}</Notice>
      </div>
    )
  return <Discovery />
}

function Discovery() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const { get, set } = useUrlFilters(params, setParams)
  const colleges = useColleges()
  const locations = useLocations()
  const [q, setQ] = useState(get('q'))
  useEffect(() => {
    const t = setTimeout(() => q !== get('q') && set('q', q.trim()), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const page = Number(get('page') || 1)
  const sort = get('sort') || 'best'
  const filters = Object.fromEntries(KEYS.map((k) => [k, get(k)]))
  const active = KEYS.filter((k) => get(k)).length
  const res = useQuery({
    queryKey: ['roommates', params.toString()],
    queryFn: () => api<Paged<StudentCardData>>(`/roommates${qs({ ...filters, sort, page, pageSize: 12 })}`),
    placeholderData: keepPreviousData,
  })
  const s = user!.student!
  const toggle = (k: string, v: string) => set(k, get(k) === v ? null : v)

  return (
    <div className="container-page py-8">
      <div className="flex flex-col gap-2 pb-6">
        <h1 className="text-3xl font-extrabold">Find roommates</h1>
        <p className="text-slate-soft">Best matches first. Scores are a compatibility estimate based on what each of you shared, not a guarantee.</p>
      </div>
      {s.completion.percent < 70 && (
        <Notice tone="warn" className="mb-6">
          Your profile is {s.completion.percent}% complete, so scores may be low. <Link to="/profile" className="font-semibold underline">Add your budget, area and lifestyle</Link> for better matches.
        </Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
        <FilterPanel activeCount={active} onClear={() => setParams(new URLSearchParams(), { replace: true })}>
          <FilterGroup label="College">
            <select className="field" value={get('collegeId')} onChange={(e) => set('collegeId', e.target.value)} aria-label="College">
              <option value="">Any college</option>
              {colleges.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName ?? c.name}
                </option>
              ))}
            </select>
          </FilterGroup>
          <FilterGroup label="Preferred area">
            <select className="field" value={get('locationId')} onChange={(e) => set('locationId', e.target.value)} aria-label="Preferred area">
              <option value="">Any area</option>
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </FilterGroup>
          <FilterGroup label="Monthly budget (₹)">
            <div className="grid grid-cols-2 gap-2">
              <input className="field" inputMode="numeric" placeholder="Min" aria-label="Minimum budget" value={get('budgetMin')} onChange={(e) => set('budgetMin', e.target.value.replace(/\D/g, ''))} />
              <input className="field" inputMode="numeric" placeholder="Max" aria-label="Maximum budget" value={get('budgetMax')} onChange={(e) => set('budgetMax', e.target.value.replace(/\D/g, ''))} />
            </div>
          </FilterGroup>
          <FilterGroup label="Move-in between">
            <div className="grid grid-cols-2 gap-2">
              <input type="date" className="field px-2" aria-label="Move-in from" value={get('moveInFrom')} onChange={(e) => set('moveInFrom', e.target.value)} />
              <input type="date" className="field px-2" aria-label="Move-in to" value={get('moveInTo')} onChange={(e) => set('moveInTo', e.target.value)} />
            </div>
          </FilterGroup>
          <FilterGroup label="Accommodation">
            <div className="flex flex-wrap gap-2">
              {options('accommodationType')
                .filter((o) => o.value !== 'ANY')
                .map((o) => (
                  <Chip key={o.value} active={get('accommodationType') === o.value} onClick={() => toggle('accommodationType', o.value)}>
                    {o.label}
                  </Chip>
                ))}
            </div>
          </FilterGroup>
          <FilterGroup label="Room sharing">
            <div className="flex flex-wrap gap-2">
              {options('roomSharing')
                .filter((o) => o.value !== 'ANY')
                .map((o) => (
                  <Chip key={o.value} active={get('roomSharing') === o.value} onClick={() => toggle('roomSharing', o.value)}>
                    {o.label}
                  </Chip>
                ))}
            </div>
          </FilterGroup>
          <FilterGroup label="Lifestyle">
            <div className="flex flex-wrap gap-2">
              <Chip active={get('nonSmoker') === 'true'} onClick={() => toggle('nonSmoker', 'true')}>
                Non-smokers
              </Chip>
              {options('sleepSchedule').map((o) => (
                <Chip key={o.value} active={get('sleepSchedule') === o.value} onClick={() => toggle('sleepSchedule', o.value)}>
                  {o.label}
                </Chip>
              ))}
              <Chip active={get('minCleanliness') === '4'} onClick={() => toggle('minCleanliness', '4')}>
                Very tidy (4+)
              </Chip>
            </div>
            <select className="field mt-1" value={get('food')} onChange={(e) => set('food', e.target.value)} aria-label="Food habits">
              <option value="">Any food habits</option>
              {options('food').map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FilterGroup>
          <FilterGroup label="Verification">
            <Chip active={get('verifiedOnly') === 'true'} onClick={() => toggle('verifiedOnly', 'true')}>
              Verified students only
            </Chip>
          </FilterGroup>
        </FilterPanel>

        <div className="min-w-0">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <span className="sr-only">Search by name, course, college or area</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-soft" />
              <input className="field pl-9" placeholder="Search name, course, college or area" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-slate-soft">
                Sort
                <select className="field w-auto py-2" value={sort} onChange={(e) => set('sort', e.target.value === 'best' ? null : e.target.value)}>
                  <option value="best">Best match</option>
                  <option value="newest">Newest</option>
                  <option value="budget_asc">Lowest budget</option>
                </select>
              </label>
            </div>
          </div>
          {res.isLoading ? (
            <Spinner label="Finding matches" />
          ) : res.error ? (
            <ErrorState error={res.error} onRetry={() => res.refetch()} />
          ) : res.data!.items.length === 0 ? (
            <EmptyState
              icon={<Users className="size-5" />}
              title={active ? 'No students match these filters' : 'No other students are looking yet'}
              body={active ? 'Try widening your budget or removing a filter.' : 'Rentora is new in Lohegaon. Share it with classmates who are also looking.'}
              action={
                active ? (
                  <button className="font-semibold text-teal-700 underline" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-soft" aria-live="polite">
                {res.data!.total} student{res.data!.total === 1 ? '' : 's'} found{res.isFetching ? ', updating…' : ''}
              </p>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {res.data!.items.map((s) => (
                  <StudentCard key={s.userId} s={s} />
                ))}
              </div>
              <Pagination page={page} totalPages={res.data!.totalPages} onChange={(p) => set('page', String(p))} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
