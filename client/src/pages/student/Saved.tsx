import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { api } from '../../lib/api'
import { useSeo } from '../../lib/hooks'
import { ButtonLink, EmptyState, ErrorState, PageHeader, Pill, Spinner, cx } from '../../components/ui'
import { PropertyCard, StudentCard } from '../../components/domain'
import type { PropertyData, StudentCardData } from '../../lib/types'

export default function Saved() {
  useSeo('Saved')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'students' ? 'students' : 'properties'
  const props = useQuery({ queryKey: ['saved-properties'], queryFn: () => api<{ items: { property: PropertyData; unavailable: boolean }[] }>('/favourites/properties') })
  const students = useQuery({ queryKey: ['saved-students'], queryFn: () => api<{ items: { student: StudentCardData }[] }>('/favourites/students') })
  const q = tab === 'properties' ? props : students
  return (
    <div className="container-page py-10">
      <PageHeader title="Saved" description="Everything you save is kept in your account, on any device." />
      <div className="mb-6 flex gap-1 border-b border-line" role="tablist">
        {(['properties', 'students'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setParams(t === 'students' ? { tab: t } : {}, { replace: true })}
            className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold', tab === t ? 'border-teal text-navy' : 'border-transparent text-slate-soft hover:text-navy')}
          >
            {t === 'properties' ? `Properties (${props.data?.items.length ?? '…'})` : `Roommates (${students.data?.items.length ?? '…'})`}
          </button>
        ))}
      </div>
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : tab === 'properties' ? (
        props.data!.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {props.data!.items.map((i) => (
              <div key={i.property.id} className={cx('relative', i.unavailable && 'opacity-70')}>
                {i.unavailable && <Pill tone="amber" className="absolute bottom-3 right-3 z-10">No longer available</Pill>}
                <PropertyCard p={i.property} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Heart className="size-5" />} title="No saved properties" body="Tap the heart on any listing to keep it here." action={<ButtonLink to="/properties">Explore properties</ButtonLink>} />
        )
      ) : students.data!.items.length ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {students.data!.items.map((i) => (
            <StudentCard key={i.student.userId} s={{ ...i.student, saved: true }} />
          ))}
        </div>
      ) : (
        <EmptyState icon={<Heart className="size-5" />} title="No saved roommates" body="Save profiles you like so you can compare them later." action={<ButtonLink to="/roommates">Find roommates</ButtonLink>} />
      )}
    </div>
  )
}
