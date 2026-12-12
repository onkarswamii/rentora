import { useEffect, useState, type ReactNode } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { Button, cx } from './ui'

/** Filter sidebar on desktop, slide-over sheet on mobile. */
export function FilterPanel({ children, activeCount, onClear }: { children: ReactNode; activeCount: number; onClear: () => void }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [open])
  return (
    <>
      <Button variant="secondary" className="lg:hidden" onClick={() => setOpen(true)} aria-expanded={open}>
        <SlidersHorizontal className="size-4" /> Filters {activeCount > 0 && <span className="rounded-full bg-teal px-1.5 text-xs text-white">{activeCount}</span>}
      </Button>
      {open && <div className="fixed inset-0 z-40 bg-navy/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        className={cx(
          'z-50 flex-col gap-5 bg-white lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:rounded-[16px] lg:border lg:border-line lg:p-5',
          open ? 'fixed inset-y-0 right-0 flex w-[min(360px,90vw)] overflow-y-auto p-5 shadow-2xl' : 'hidden',
        )}
        aria-label="Filters"
      >
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold text-navy">Filters</p>
          <div className="flex items-center gap-1">
            {activeCount > 0 && (
              <button className="text-sm font-semibold text-teal-700 hover:underline" onClick={onClear}>
                Clear filters
              </button>
            )}
            <button className="ml-2 rounded-md p-1 text-slate-soft hover:bg-mist lg:hidden" onClick={() => setOpen(false)} aria-label="Close filters">
              <X className="size-5" />
            </button>
          </div>
        </div>
        {children}
        <Button className="lg:hidden" onClick={() => setOpen(false)}>
          Show results
        </Button>
      </aside>
    </>
  )
}

export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 border-t border-line pt-4 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="mb-2 text-sm font-bold text-navy">{label}</legend>
      {children}
    </fieldset>
  )
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx('rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors', active ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink hover:border-navy/30')}
    >
      {children}
    </button>
  )
}

/** URL-backed filter state, so results are shareable and survive refresh. */
export function useUrlFilters(params: URLSearchParams, setParams: (p: URLSearchParams, o?: { replace?: boolean }) => void) {
  const get = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string | null | undefined) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    if (k !== 'page') p.delete('page')
    setParams(p, { replace: true })
  }
  return { get, set }
}
