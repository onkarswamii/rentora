import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Loader2, X, ChevronLeft, ChevronRight, User } from 'lucide-react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark'
const variants: Record<Variant, string> = {
  primary: 'bg-teal text-white hover:bg-teal-700 active:bg-teal-800',
  secondary: 'bg-white text-navy border border-line hover:border-navy/30 hover:bg-mist',
  ghost: 'text-navy hover:bg-navy/5',
  danger: 'bg-danger text-white hover:bg-orange-800',
  dark: 'bg-navy text-white hover:bg-navy-800',
}
const sizes = { sm: 'h-8 px-3 text-sm gap-1.5', md: 'h-10 px-4 text-[15px] gap-2', lg: 'h-12 px-6 text-base gap-2' }

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: keyof typeof sizes
  loading?: boolean
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
})

export function ButtonLink({ to, variant = 'primary', size = 'md', className, children }: { to: string; variant?: Variant; size?: keyof typeof sizes; className?: string; children: ReactNode }) {
  return (
    <Link to={to} className={cx('inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold transition-colors', variants[variant], sizes[size], className)}>
      {children}
    </Link>
  )
}

export function Field({ label, error, hint, children, required, htmlFor, className }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; required?: boolean; htmlFor?: string; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-navy">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-slate-soft">{hint}</p>
      ) : null}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: ReactNode }
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, id, className, required, ...rest }, ref) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} required={required} className={className}>
      <input ref={ref} id={fid} className="field" aria-invalid={error ? true : undefined} aria-describedby={error ? `${fid}-error` : undefined} required={required} {...rest} />
    </Field>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; hint?: ReactNode; options: { value: string; label: string }[]; placeholder?: string }
export function Select({ label, error, hint, options, placeholder, id, className, required, ...rest }: SelectProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} required={required} className={className}>
      <select id={fid} className="field appearance-auto" aria-invalid={error ? true : undefined} required={required} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: ReactNode }
export function Textarea({ label, error, hint, id, className, required, ...rest }: TextareaProps) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} required={required} className={className}>
      <textarea id={fid} className="field min-h-28 resize-y" aria-invalid={error ? true : undefined} required={required} {...rest} />
    </Field>
  )
}

export function Checkbox({ label, checked, onChange, description, id }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; description?: ReactNode; id?: string }) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className="flex items-start gap-3">
      <input id={fid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0 accent-teal" />
      <label htmlFor={fid} className="text-sm">
        <span className="font-medium text-ink">{label}</span>
        {description && <span className="block text-slate-soft">{description}</span>}
      </label>
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-soft" role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}…</span>
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-start gap-3 p-6" role="alert">
      <p className="font-semibold text-navy">This didn’t load.</p>
      <p className="text-sm text-slate-soft">{(error as Error)?.message ?? 'Something went wrong.'}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-line bg-white px-6 py-12 text-center">
      {icon && <div className="grid size-12 place-items-center rounded-full bg-mint text-teal-700">{icon}</div>}
      <p className="text-lg font-bold text-navy">{title}</p>
      {body && <p className="max-w-md text-sm text-slate-soft">{body}</p>}
      {action}
    </div>
  )
}

export function VerifiedBadge({ className, label = 'Verified' }: { className?: string; label?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-xs font-semibold text-teal-800', className)} title="Verified by the Rentora team">
      <BadgeCheck className="size-3.5" aria-hidden />
      {label}
    </span>
  )
}

export function Pill({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'teal' | 'amber' | 'danger' | 'navy'; className?: string }) {
  const tones = {
    neutral: 'bg-mist text-ink border border-line',
    teal: 'bg-mint text-teal-800',
    amber: 'bg-amber-soft text-[#8a5c06]',
    danger: 'bg-danger-soft text-danger',
    navy: 'bg-navy text-white',
  }
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone], className)}>{children}</span>
}

export function Avatar({ src, name, size = 40 }: { src?: string | null; name: string; size?: number }) {
  return src ? (
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full bg-mist object-cover" style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-navy-700 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {name.trim()[0]?.toUpperCase() ?? <User className="size-4" />}
    </span>
  )
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(520px,calc(100vw-24px))] rounded-[16px] p-0 shadow-2xl backdrop:bg-navy/50"
      aria-labelledby="modal-title"
    >
      {open && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 id="modal-title" className="text-lg font-bold">
              {title}
            </h2>
            <button onClick={onClose} className="rounded-md p-1 text-slate-soft hover:bg-mist" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
          <div className="px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null
  return (
    <nav className="flex items-center justify-center gap-2 pt-6" aria-label="Pagination">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-4" /> Previous
      </Button>
      <span className="px-2 text-sm text-slate-soft">
        Page {page} of {totalPages}
      </span>
      <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight className="size-4" />
      </Button>
    </nav>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-slate-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'danger' | 'success'; children: ReactNode; className?: string }) {
  const tones = {
    info: 'bg-white border-line text-ink',
    warn: 'bg-amber-soft border-[#f0d9a8] text-[#6b4a07]',
    danger: 'bg-danger-soft border-[#f6c9b5] text-[#8a2e08]',
    success: 'bg-mint border-[#bfe8dd] text-teal-800',
  }
  return <div className={cx('rounded-xl border px-4 py-3 text-sm', tones[tone], className)}>{children}</div>
}
