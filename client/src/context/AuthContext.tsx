import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { connectSocket, disconnectSocket } from '../lib/socket'
import type { Me } from '../lib/types'

interface AuthState {
  user: Me | null
  loading: boolean
  setUser: (u: Me | null) => void
  refresh: () => Promise<void>
  logout: () => Promise<void>
  unreadMessages: number
  unreadNotifications: number
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUserState] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const { user } = await api<{ user: Me | null }>('/auth/me')
      setUserState(user)
    } catch {
      setUserState(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const setUser = useCallback(
    (u: Me | null) => {
      setUserState(u)
      if (!u) qc.clear()
    },
    [qc],
  )

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    disconnectSocket()
    setUserState(null)
    qc.clear()
  }, [qc])

  // Unread counters: refreshed by socket events, with polling as a fallback.
  const enabled = Boolean(user)
  const msgs = useQuery({
    queryKey: ['unread-messages'],
    queryFn: () => api<{ count: number }>('/messages/unread-count'),
    enabled,
    refetchInterval: 30000,
  })
  const notifs = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ items: any[]; unread: number }>('/notifications'),
    enabled,
    refetchInterval: 30000,
  })

  useEffect(() => {
    if (!user) return
    let active = true
    connectSocket().then((s) => {
      if (!active) return
      s.on('message', (p: { conversationId: string }) => {
        qc.invalidateQueries({ queryKey: ['unread-messages'] })
        qc.invalidateQueries({ queryKey: ['conversations'] })
        qc.invalidateQueries({ queryKey: ['conversation', p.conversationId] })
      })
      s.on('read', (p: { conversationId: string }) => qc.invalidateQueries({ queryKey: ['conversation', p.conversationId] }))
      s.on('notification', () => {
        qc.invalidateQueries({ queryKey: ['notifications'] })
        qc.invalidateQueries({ queryKey: ['connections'] })
      })
    })
    return () => {
      active = false
      disconnectSocket()
    }
  }, [user?.id, qc])

  return (
    <Ctx.Provider
      value={{
        user,
        loading,
        setUser,
        refresh,
        logout,
        unreadMessages: msgs.data?.count ?? 0,
        unreadNotifications: notifs.data?.unread ?? 0,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside provider')
  return v
}
