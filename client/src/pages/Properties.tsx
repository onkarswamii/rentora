import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Search, Building2 } from 'lucide-react'
import { api, qs } from '../lib/api'
import { useColleges, useLocations, useSeo } from '../lib/hooks'
import { EmptyState, ErrorState, Pagination, Spinner } from '../components/ui'
import { PropertyCard } from '../components/domain'
import { FilterPanel, FilterGroup, Chip, useUrlFilters } from '../components/FilterPanel'
import { options } from '../lib/format'
import type { Paged, PropertyData } from '../lib/types'

const KEYS = ['q', 'locationId', 'collegeId', 'minRent', 'maxRent', 'type', 'furnishing', 'bedrooms', 'moveInBy', 'shared', 'verifiedOwner', 'includeUnavailable']

/** Text search with suggestions drawn from real areas and colleges. */
function AreaSearch({ value, onCommit }: { value: string; onCommit: (v: string, pick?: { kind: 'area' | 'college'; id: string }) => void }) {
  const locations = useLocations()
  const colleges = useColleges()
  const [text, setText] = useState(value)
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => setText(value), [value])
  const suggestions = useMemo(() => {
    const t = text.trim().toLowerCase()
    if (!t) return []
    const a = (locations.data ?? []).filter((l) => l.name.toLowerCase().includes(t)).slice(0, 5).map((l) => ({ kind: 'area' as const, id: l.id, label: l.name, sub: `Area in ${l.city}` }))
    const c = (colleges.data ?? [])
      .filter((c) => c.name.toLowerCase().includes(t) || c.shortName?.toLowerCase().includes(t))
      .slice(0, 4)
      .map((c) => ({ kind: 'college' as const, id: c.id, label: c.shortName ? `${c.shortName} – ${c.name}` : c.name, sub: 'Near this college' }))
    return [...a, ...c]
  }, [text, locations.data, colleges.data])
  useEffect(() => {
    const h = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  return (
    <div className="relative flex-1" ref={box}>
      <label className="relative block">
        <span className="sr-only">Search by area, college or landmark</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-soft" />
        <input
          className="field pl-9"
          placeholder="Search area, college or landmark, e.g. Lohegaon"
          value={text}
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls="area-suggestions"
          aria-autocomplete="list"
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            setHi(0)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setHi((h) => Math.min(h + 1, suggestions.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setHi((h) => Math.max(h - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              const s = open ? suggestions[hi] : undefined
              if (s) onCommit('', { kind: s.kind, id: s.id })
              else onCommit(text.trim())
              setOpen(false)
            } else if (e.key === 'Escape') setOpen(false)
          }}
        />
      </label>
      {open && suggestions.length > 0 && (
        <ul id="area-suggestions" role="listbox" className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white py-1 shadow-xl">
          {suggestions.map((s, i) => (
            <li key={`${s.kind}-${s.id}`} role="option" aria-selected={i === hi}>
              <button
                type="button"
                className={`flex w-full flex-col px-4 py-2 text-left ${i === hi ? 'bg-mist' : ''}`}
                onMouseEnter={() => setHi(i)}
                onClick={() => {
                  onCommit('', { kind: s.kind, id: s.id })
                  setOpen(false)
                }}
              >
                <span className="font-semibold text-navy">{s.label}</span>
                <span className="text-xs text-slate-soft">{s.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Properties() {
  useSeo('Find properties', 'Browse reviewed student flats, PGs and hostels near ADYPU and across Pune. Filter by rent, area, furnishing and move-in date.')
  const [params, setParams] = useSearchParams()
  const { get, set } = useUrlFilters(params, setParams)
  const locations = useLocations()
  const colleges = useColleges()
  const page = Number(get('page') || 1)
  const sort = get('sort') || 'relevant'
  const active = KEYS.filter((k) => get(k)).length
  const filters = Object.fromEntries(KEYS.map((k) => [k, get(k)]))
  const res = useQuery({
    queryKey: ['properties', 'search', params.toString()],
    queryFn: () => api<Paged<PropertyData>>(`/properties${qs({ ...filters, sort, page, pageSize: 12 })}`),
    placeholderData: keepPreviousData,
  })
  const types = get('type') ? get('type').split(',') : []
  const toggleType = (t: string) => set('type', (types.includes(t) ? types.filter((x) => x !== t) : [...types, t]).join(','))
  const toggle = (k: string, v: string) => set(k, get(k) === v ? null : v)
  const clear = () => setParams(new URLSearchParams(), { replace: true })
  const activeArea = locations.data?.find((l) => l.id === get('locationId'))?.name
  const activeCollege = colleges.data?.find((c) => c.id === get('collegeId'))

  return (
    <div className="container-page py-8">
      <div className="pb-6">
        <h1 className="text-3xl font-extrabold">Find properties</h1>
        <p className="mt-1 text-slate-soft">Every listing is reviewed by the Rentora team before it appears here.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
        <FilterPanel activeCount={active} onClear={clear}>
          <FilterGroup label="Area">
            <select className="field" value={get('locationId')} onChange={(e) => set('locationId', e.target.value)} aria-label="Area">
              <option value="">Any area in Pune</option>
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </FilterGroup>
          <FilterGroup label="Near college">
            <select className="field" value={get('collegeId')} onChange={(e) => set('collegeId', e.target.value)} aria-label="Near college">
              <option value="">Any college</option>
              {colleges.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName ?? c.name}
                </option>
              ))}
            </select>
          </FilterGroup>
          <FilterGroup label="Monthly rent (₹)">
            <div className="grid grid-cols-2 gap-2">
              <input className="field" inputMode="numeric" placeholder="Min" aria-label="Minimum rent" value={get('minRent')} onChange={(e) => set('minRent', e.target.value.replace(/\D/g, ''))} />
              <input className="field" inputMode="numeric" placeholder="Max" aria-label="Maximum rent" value={get('maxRent')} onChange={(e) => set('maxRent', e.target.value.replace(/\D/g, ''))} />
            </div>
          </FilterGroup>
          <FilterGroup label="Property type">
            <div className="flex flex-wrap gap-2">
              {options('propertyType').map((o) => (
                <Chip key={o.value} active={types.includes(o.value)} onClick={() => toggleType(o.value)}>
                  {o.label}
                </Chip>
              ))}
            </div>
          </FilterGroup>
          <FilterGroup label="Furnishing">
            <div className="flex flex-wrap gap-2">
              {options('furnishing').map((o) => (
                <Chip key={o.value} active={get('furnishing') === o.value} onClick={() => toggle('furnishing', o.value)}>
                  {o.label}
                </Chip>
              ))}
            </div>
          </FilterGroup>
          <FilterGroup label="Bedrooms">
            <div className="flex flex-wrap gap-2">
              {['1', '2', '3', '4'].map((b) => (
                <Chip key={b} active={get('bedrooms') === b} onClick={() => toggle('bedrooms', b)}>
                  {b}+
                </Chip>
              ))}
            </div>
          </FilterGroup>
          <FilterGroup label="Move in by">
            <input type="date" className="field" aria-label="Available by date" value={get('moveInBy')} onChange={(e) => set('moveInBy', e.target.value)} />
          </FilterGroup>
          <FilterGroup label="More">
            <div className="flex flex-wrap gap-2">
              <Chip active={get('shared') === 'true'} onClick={() => toggle('shared', 'true')}>
                Shared accommodation
              </Chip>
              <Chip active={get('verifiedOwner') === 'true'} onClick={() => toggle('verifiedOwner', 'true')}>
                Verified owners
              </Chip>
              <Chip active={get('includeUnavailable') === 'true'} onClick={() => toggle('includeUnavailable', 'true')}>
                Include rented
              </Chip>
            </div>
          </FilterGroup>
        </FilterPanel>

        <div className="min-w-0">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <AreaSearch
              value={get('q')}
              onCommit={(text, pick) => {
                const p = new URLSearchParams(params)
                p.delete('page')
                if (pick?.kind === 'area') {
                  p.set('locationId', pick.id)
                  p.delete('q')
                } else if (pick?.kind === 'college') {
                  p.set('collegeId', pick.id)
                  p.delete('q')
                } else if (text) p.set('q', text)
                else p.delete('q')
                setParams(p, { replace: true })
              }}
            />
            <label className="flex items-center gap-2 text-sm text-slate-soft">
              Sort
              <select className="field w-auto py-2" value={sort} onChange={(e) => set('sort', e.target.value === 'relevant' ? null : e.target.value)}>
                <option value="relevant">Most relevant</option>
                <option value="rent_asc">Lowest rent</option>
                <option value="rent_desc">Highest rent</option>
                <option value="newest">Recently posted</option>
              </select>
            </label>
          </div>
          {(activeArea || activeCollege || get('q')) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {activeArea && <Chip active onClick={() => set('locationId', null)}>Area: {activeArea} ×</Chip>}
              {activeCollege && <Chip active onClick={() => set('collegeId', null)}>Near {activeCollege.shortName ?? activeCollege.name} ×</Chip>}
              {get('q') && <Chip active onClick={() => set('q', null)}>“{get('q')}” ×</Chip>}
            </div>
          )}
          {res.isLoading ? (
            <Spinner label="Searching" />
          ) : res.error ? (
            <ErrorState error={res.error} onRetry={() => res.refetch()} />
          ) : res.data!.items.length === 0 ? (
            <EmptyState
              icon={<Building2 className="size-5" />}
              title={active ? 'No properties match your search' : 'No listings are live yet'}
              body={active ? 'Try a higher budget, a nearby area, or fewer filters.' : 'Owners around Lohegaon are adding listings. Check back soon.'}
              action={
                active ? (
                  <button onClick={clear} className="font-semibold text-teal-700 underline">
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-soft" aria-live="polite">
                {res.data!.total} propert{res.data!.total === 1 ? 'y' : 'ies'}{res.isFetching ? ', updating…' : ''}
              </p>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {res.data!.items.map((p) => (
                  <PropertyCard key={p.id} p={p} />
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
