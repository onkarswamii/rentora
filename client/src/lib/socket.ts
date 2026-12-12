import { io, type Socket } from 'socket.io-client'
import { api } from './api'

let socket: Socket | null = null

/**
 * Real-time channel for messages and notifications. Messages are always persisted through the
 * REST API first; the socket only pushes "something changed" so the UI refreshes instantly.
 * If the socket can't connect, the UI falls back to periodic polling.
 */
export async function connectSocket(): Promise<Socket> {
  if (socket) return socket
  const url = (import.meta.env.VITE_SOCKET_URL as string | undefined) || undefined // same origin by default
  socket = io(url ?? '/', {
    path: '/socket.io',
    autoConnect: false,
    withCredentials: true,
    auth: async (cb) => {
      try {
        const { token } = await api<{ token: string }>('/auth/socket-token')
        cb({ token })
      } catch {
        cb({})
      }
    },
  })
  socket.connect()
  return socket
}

export function disconnectSocket() {
  socket?.disconnect()
  socket = null
}

export const getSocket = () => socket
