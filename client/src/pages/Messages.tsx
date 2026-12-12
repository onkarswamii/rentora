import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Send, MessagesSquare, Flag, Ban, Building2, MoreVertical } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useSeo } from '../lib/hooks'
import { Avatar, Button, ErrorState, Modal, Notice, Spinner, VerifiedBadge, cx } from '../components/ui'
import { ReportDialog } from '../components/domain'
import { clockTime, date, inr, timeAgo } from '../lib/format'
import { useToast } from '../components/ui/Toast'
import { getSocket } from '../lib/socket'

interface Conv {
  id: string
  type: 'ROOMMATE' | 'ENQUIRY'
  property: { id: string; title: string } | null
  other: { id: string; displayName: string; photoUrl: string | null; verified: boolean; role: string; blockedByMe: boolean } | null
  lastMessage: { body: string; createdAt: string; mine: boolean } | null
  unread: number
}

function ConversationList({ activeId }: { activeId?: string }) {
  const q = useQuery({ queryKey: ['conversations'], queryFn: () => api<{ items: Conv[] }>('/messages/conversations'), refetchInterval: () => (getSocket()?.connected ? false : 15000) })
  if (q.isLoading) return <Spinner label="Loading conversations" />
  if (q.error) return <div className="p-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
  if (!q.data!.items.length)
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
        <MessagesSquare className="size-8 text-slate-soft" />
        <p className="font-bold text-navy">No conversations yet</p>
        <p className="text-sm text-slate-soft">Accept a connection or send an enquiry on a property to start chatting.</p>
      </div>
    )
  return (
    <ul className="divide-y divide-line">
      {q.data!.items.map((c) => (
        <li key={c.id}>
          <Link to={`/messages/${c.id}`} className={cx('flex gap-3 px-4 py-3.5 hover:bg-mist', activeId === c.id && 'bg-mint/60')} aria-current={activeId === c.id ? 'page' : undefined}>
            <Avatar src={c.other?.photoUrl} name={c.other?.displayName ?? '?'} size={44} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cx('truncate text-[15px] text-navy', c.unread ? 'font-extrabold' : 'font-semibold')}>{c.other?.displayName ?? 'Deleted user'}</span>
                {c.lastMessage && <span className="shrink-0 text-xs text-slate-soft">{timeAgo(c.lastMessage.createdAt)}</span>}
              </span>
              {c.property && (
                <span className="flex items-center gap-1 truncate text-xs text-teal-800">
                  <Building2 className="size-3" /> {c.property.title}
                </span>
              )}
              <span className="flex items-center justify-between gap-2">
                <span className={cx('truncate text-sm', c.unread ? 'text-ink' : 'text-slate-soft')}>{c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : ''}${c.lastMessage.body}` : 'Say hello'}</span>
                {c.unread > 0 && (
                  <span className="shrink-0 rounded-full bg-teal px-1.5 text-xs font-bold leading-5 text-white" aria-label={`${c.unread} unread`}>
                    {c.unread}
                  </span>
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

interface Msg {
  id: string
  body: string
  createdAt: string
  readAt: string | null
  mine: boolean
  senderId: string
}

function Thread({ id }: { id: string }) {
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [menu, setMenu] = useState(false)
  const [report, setReport] = useState<string | null | undefined>(undefined)
  const [blockOpen, setBlockOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const q = useQuery({
    queryKey: ['conversation', id],
    queryFn: () => api<{ conversation: any; messages: Msg[]; hasMore: boolean }>(`/messages/conversations/${id}`),
    refetchInterval: () => (getSocket()?.connected ? false : 8000),
  })
  const msgs = q.data?.messages ?? []
  const lastIncoming = [...msgs].reverse().find((m) => !m.mine && !m.readAt)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length, id])

  useEffect(() => {
    if (!lastIncoming) return
    api(`/messages/conversations/${id}/read`, { method: 'POST' }).then(() => {
      qc.invalidateQueries({ queryKey: ['unread-messages'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    })
  }, [lastIncoming?.id, id, qc])

  if (q.isLoading) return <Spinner />
  if (q.error) return <div className="p-6"><ErrorState error={q.error} /></div>
  const c = q.data!.conversation

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setSending(true)
    try {
      const r = await api<{ message: Msg }>(`/messages/conversations/${id}/messages`, { body: { body } })
      setText('')
      qc.setQueryData(['conversation', id], (old: any) => (old && !old.messages.some((m: Msg) => m.id === r.message.id) ? { ...old, messages: [...old.messages, r.message] } : old))
      qc.invalidateQueries({ queryKey: ['conversations'] })
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  const block = async () => {
    try {
      await api('/users/blocks', { body: { userId: c.other.id } })
      toast.success(`${c.other.displayName} is blocked`)
      setBlockOpen(false)
      q.refetch()
      qc.invalidateQueries({ queryKey: ['conversations'] })
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const groups: { day: string; items: Msg[] }[] = []
  for (const m of msgs) {
    const d = date(m.createdAt, { weekday: 'short', day: 'numeric', month: 'short' })
    if (groups.at(-1)?.day !== d) groups.push({ day: d, items: [] })
    groups.at(-1)!.items.push(m)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        <button className="rounded-md p-1 text-navy md:hidden" onClick={() => navigate('/messages')} aria-label="Back to conversations">
          <ChevronLeft className="size-5" />
        </button>
        <Avatar src={c.other?.photoUrl} name={c.other?.displayName ?? '?'} size={40} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-bold text-navy">
            {c.other?.role === 'STUDENT' && user?.role === 'STUDENT' ? (
              <Link to={`/students/${c.other.id}`} className="truncate hover:underline">
                {c.other.displayName}
              </Link>
            ) : (
              <span className="truncate">{c.other?.displayName ?? 'Deleted user'}</span>
            )}
            {c.other?.verified && <VerifiedBadge label="" className="px-1" />}
          </p>
          {c.property ? (
            <Link to={`/properties/${c.property.id}`} className="block truncate text-xs text-teal-800 hover:underline">
              About: {c.property.title}, {inr(c.property.rent)}/month
            </Link>
          ) : (
            <p className="text-xs text-slate-soft">{c.other?.role === 'OWNER' ? 'Property owner' : 'Roommate connection'}</p>
          )}
        </div>
        {c.other && (
          <div className="relative">
            <button className="rounded-md p-2 text-slate-soft hover:bg-mist" onClick={() => setMenu((m) => !m)} aria-label="Conversation options" aria-expanded={menu}>
              <MoreVertical className="size-5" />
            </button>
            {menu && (
              <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-line bg-white py-1 shadow-xl" role="menu">
                <button role="menuitem" className="flex w-full items-center gap-2 px-4 py-2 text-sm hover:bg-mist" onClick={() => { setMenu(false); setReport(null) }}>
                  <Flag className="size-4" /> Report {c.other.displayName}
                </button>
                {!c.other.blockedByMe && (
                  <button role="menuitem" className="flex w-full items-center gap-2 px-4 py-2 text-sm text-danger hover:bg-mist" onClick={() => { setMenu(false); setBlockOpen(true) }}>
                    <Ban className="size-4" /> Block
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-mist px-4 py-4" aria-live="polite">
        {groups.length === 0 && <p className="py-10 text-center text-sm text-slate-soft">No messages yet. Say hello.</p>}
        {groups.map((g) => (
          <div key={g.day}>
            <p className="my-3 text-center text-xs font-semibold text-slate-soft">{g.day}</p>
            <ul className="space-y-1.5">
              {g.items.map((m) => (
                <li key={m.id} className={cx('group flex', m.mine ? 'justify-end' : 'justify-start')}>
                  <div className={cx('max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] shadow-sm', m.mine ? 'rounded-br-md bg-navy text-white' : 'rounded-bl-md bg-white text-ink')}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={cx('mt-0.5 text-right text-[11px]', m.mine ? 'text-white/60' : 'text-slate-soft')}>
                      {clockTime(m.createdAt)}
                      {m.mine && (m.readAt ? ', seen' : ', sent')}
                    </p>
                  </div>
                  {!m.mine && (
                    <button className="ml-1 self-center rounded p-1 text-slate-soft opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100" onClick={() => setReport(m.id)} aria-label="Report this message">
                      <Flag className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {c.canSend ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-line bg-white p-3">
          <label className="flex-1">
            <span className="sr-only">Message</span>
            <textarea
              className="field max-h-36 min-h-[44px] resize-none py-2.5"
              rows={1}
              placeholder="Write a message"
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
          </label>
          <Button type="submit" loading={sending} disabled={!text.trim()} className="h-11" aria-label="Send message">
            <Send className="size-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      ) : (
        <div className="border-t border-line bg-white p-4">
          <Notice>{c.other?.blockedByMe ? 'You blocked this person, so you can’t send messages.' : 'You can’t send messages in this conversation any more.'}</Notice>
        </div>
      )}
      {c.other && <ReportDialog open={report !== undefined} onClose={() => setReport(undefined)} kind="user" targetId={c.other.id} messageId={report ?? undefined} name={c.other.displayName} />}
      <Modal
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title={`Block ${c.other?.displayName}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBlockOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={block}>
              Block
            </Button>
          </>
        }
      >
        <p className="text-sm">Neither of you will be able to send messages, and any roommate connection will be removed.</p>
      </Modal>
    </div>
  )
}

export default function Messages() {
  useSeo('Messages')
  const { id } = useParams()
  return (
    <div className="container-page flex flex-1 py-4 md:py-6">
      <div className="flex h-[calc(100dvh-6.5rem)] min-h-[480px] w-full overflow-hidden rounded-[16px] border border-line bg-white md:h-[calc(100dvh-8rem)]">
        <aside className={cx('w-full shrink-0 overflow-y-auto border-r border-line md:block md:w-[340px]', id ? 'hidden' : 'block')} aria-label="Conversations">
          <h1 className="border-b border-line px-4 py-4 text-xl font-extrabold">Messages</h1>
          <ConversationList activeId={id} />
        </aside>
        <section className={cx('min-w-0 flex-1', id ? 'flex flex-col' : 'hidden md:flex md:flex-col')}>
          {id ? (
            <Thread key={id} id={id} />
          ) : (
            <div className="m-auto flex flex-col items-center gap-2 p-8 text-center">
              <MessagesSquare className="size-10 text-slate-soft" />
              <p className="font-bold text-navy">Select a conversation</p>
              <p className="max-w-xs text-sm text-slate-soft">Messages are private between you and the other person. Never share bank details or pay before visiting.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
