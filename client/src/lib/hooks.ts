import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface College {
  id: string
  name: string
  shortName: string | null
  city: string
  location: { id: string; name: string } | null
}
export interface LocationRef {
  id: string
  name: string
  city: string
  slug: string
}

export const useColleges = () =>
  useQuery({ queryKey: ['colleges'], queryFn: () => api<{ items: College[] }>('/meta/colleges').then((r) => r.items), staleTime: 3600_000 })

export const useLocations = () =>
  useQuery({ queryKey: ['locations'], queryFn: () => api<{ items: LocationRef[] }>('/meta/locations').then((r) => r.items), staleTime: 3600_000 })

export const useAppConfig = () =>
  useQuery({
    queryKey: ['config'],
    queryFn: () => api<{ emailConfigured: boolean; listingModeration: boolean; paymentsActive: boolean; storage: string }>('/meta/config'),
    staleTime: 3600_000,
  })

const SITE = 'Rentora'
/** Sets per-page <title>, description and Open Graph tags. */
export function useSeo(title: string, description?: string) {
  useEffect(() => {
    const full = title ? `${title} | ${SITE}` : `${SITE} | Find Your People. Find Your Place.`
    document.title = full
    const set = (sel: string, attr: string, key: string, val: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(sel)
      if (!el) {
        el = document.createElement('meta')
        el.setAttribute(attr, key)
        document.head.appendChild(el)
      }
      el.content = val
    }
    const desc = description ?? 'Rentora helps college students find compatible roommates and affordable accommodation near their college, starting in Lohegaon, Pune.'
    set('meta[name="description"]', 'name', 'description', desc)
    set('meta[property="og:title"]', 'property', 'og:title', full)
    set('meta[property="og:description"]', 'property', 'og:description', desc)
  }, [title, description])
}
