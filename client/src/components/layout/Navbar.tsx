import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogOut, Menu, MessageSquare, X, LayoutDashboard, UserRound, Settings, Heart, Users, ShieldCheck, Building2 } from 'lucide-react'
import { useQueryClient, useMutation } from '@tanstack/react-query'
import { Logo } from './Logo'
import { useAuth } from '../../context/AuthContext'
import { Avatar, ButtonLink, cx } from '../ui'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/format'

const publicLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/roommates', label: 'Find Roommates' },
  { to: '/properties', label: 'Find Properties' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/about', label: 'About Us' },
]

export function dashboardPath(role?: string) {
  return role === 'ADMIN' ? '/admin' : role === 'OWNER' ? '/owner' : '/dashboard'
}

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut()
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onOut()
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', k)
    }
  }, [ref, onOut])
}

function NotificationMenu() {
  const { unreadNotifications } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, () => setOpen(false))
  const data = qc.getQueryData<{ items: any[]; unread: number }>(['notifications'])
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) })
  const readOne = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) })

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative grid size-10 place-items-center rounded-full text-navy hover:bg-navy/5"
        aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="size-5" />
        {unreadNotifications > 0 && (
          <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-teal px-1 text-[11px] font-bold leading-[18px] text-white">
            {unreadNotifications > 9 ? '9+' : unreadNotifications}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-[14px] border border-line bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-bold text-navy">Notifications</p>
            {unreadNotifications > 0 && (
              <button className="text-sm font-semibold text-teal-700 hover:underline" onClick={() => readAll.mutate()}>
                Mark all as read
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {!data?.items.length && <li className="px-4 py-8 text-center text-sm text-slate-soft">You’re all caught up.</li>}
            {data?.items.slice(0, 12).map((n) => (
              <li key={n.id}>
                <button
                  className={cx('flex w-full gap-3 px-4 py-3 text-left hover:bg-mist', !n.readAt && 'bg-mint/40')}
                  onClick={() => {
                    if (!n.readAt) readOne.mutate(n.id)
                    setOpen(false)
                    if (n.link) navigate(n.link)
                  }}
                >
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-teal')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-navy">{n.title}</span>
                    {n.body && <span className="block truncate text-sm text-slate-soft">{n.body}</span>}
                    <span className="block text-xs text-slate-soft">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-teal-700 hover:bg-mist">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useOutside(ref, () => setOpen(false))
  if (!user) return null
  const name = user.student?.displayName ?? user.owner?.displayName ?? user.fullName
  const photo = user.student?.photoUrl ?? user.owner?.photoUrl
  const items =
    user.role === 'STUDENT'
      ? [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/profile', label: 'My profile', icon: UserRound },
          { to: '/connections', label: 'Connections', icon: Users },
          { to: '/saved', label: 'Saved', icon: Heart },
          { to: '/verification', label: 'Verification', icon: ShieldCheck },
          { to: '/settings', label: 'Account settings', icon: Settings },
        ]
      : user.role === 'OWNER'
        ? [
            { to: '/owner', label: 'Owner dashboard', icon: LayoutDashboard },
            { to: '/owner/properties', label: 'My properties', icon: Building2 },
            { to: '/owner/profile', label: 'Owner profile', icon: UserRound },
            { to: '/settings', label: 'Account settings', icon: Settings },
          ]
        : [
            { to: '/admin', label: 'Admin dashboard', icon: LayoutDashboard },
            { to: '/settings', label: 'Account settings', icon: Settings },
          ]
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-navy/5" aria-expanded={open} aria-haspopup="menu">
        <Avatar src={photo} name={name} size={32} />
        <span className="hidden max-w-[120px] truncate text-sm font-semibold text-navy lg:block">{name}</span>
        <ChevronDown className="size-4 text-slate-soft" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-[14px] border border-line bg-white py-1 shadow-xl">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-bold text-navy">{user.fullName}</p>
            <p className="truncate text-xs text-slate-soft">{user.email}</p>
          </div>
          {items.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-mist">
              <Icon className="size-4 text-slate-soft" /> {label}
            </Link>
          ))}
          <button
            role="menuitem"
            onClick={async () => {
              setOpen(false)
              await logout()
              navigate('/')
            }}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-sm text-ink hover:bg-mist"
          >
            <LogOut className="size-4 text-slate-soft" /> Log out
          </button>
        </div>
      )}
    </div>
  )
}

export function Navbar() {
  const { user, loading, unreadMessages } = useAuth()
  const [mobile, setMobile] = useState(false)
  const loc = useLocation()
  useEffect(() => setMobile(false), [loc.pathname])
  useEffect(() => {
    document.body.style.overflow = mobile ? 'hidden' : ''
  }, [mobile])

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cx('rounded-lg px-3 py-2 text-[15px] font-semibold transition-colors', isActive ? 'text-teal-700' : 'text-ink/80 hover:text-navy')

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-navy focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <div className="container-page flex h-16 items-center gap-4">
        <Logo />
        <nav className="ml-6 hidden items-center gap-0.5 lg:flex" aria-label="Main">
          {publicLinks.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          {!loading && !user && (
            <div className="hidden items-center gap-2 sm:flex">
              <ButtonLink to="/login" variant="ghost">
                Login
              </ButtonLink>
              <ButtonLink to="/register">Sign Up</ButtonLink>
            </div>
          )}
          {user && (
            <>
              <ButtonLink to={dashboardPath(user.role)} variant="ghost" size="sm" className="hidden md:inline-flex">
                Dashboard
              </ButtonLink>
              {user.role !== 'ADMIN' && (
                <Link to="/messages" className="relative grid size-10 place-items-center rounded-full text-navy hover:bg-navy/5" aria-label={`Messages${unreadMessages ? `, ${unreadMessages} unread` : ''}`}>
                  <MessageSquare className="size-5" />
                  {unreadMessages > 0 && (
                    <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-teal px-1 text-[11px] font-bold leading-[18px] text-white">
                      {unreadMessages > 9 ? '9+' : unreadMessages}
                    </span>
                  )}
                </Link>
              )}
              <NotificationMenu />
              <UserMenu />
            </>
          )}
          <button className="grid size-10 place-items-center rounded-lg text-navy hover:bg-navy/5 lg:hidden" onClick={() => setMobile((m) => !m)} aria-label={mobile ? 'Close menu' : 'Open menu'} aria-expanded={mobile}>
            {mobile ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>
      {mobile && (
        <div className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-white lg:hidden">
          <nav className="container-page flex flex-col py-4" aria-label="Mobile">
            {publicLinks.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => cx('border-b border-line py-4 text-lg font-semibold', isActive ? 'text-teal-700' : 'text-navy')}>
                {l.label}
              </NavLink>
            ))}
            <NavLink to="/faq" className="border-b border-line py-4 text-lg font-semibold text-navy">
              FAQ
            </NavLink>
            <NavLink to="/contact" className="border-b border-line py-4 text-lg font-semibold text-navy">
              Contact
            </NavLink>
            {user ? (
              <ButtonLink to={dashboardPath(user.role)} size="lg" className="mt-6">
                Go to dashboard
              </ButtonLink>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3">
                <ButtonLink to="/login" variant="secondary" size="lg">
                  Login
                </ButtonLink>
                <ButtonLink to="/register" size="lg">
                  Sign Up
                </ButtonLink>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  )
}
