import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'

/* ═══════════════════════════ 基础容器 ═══════════════════════════ */

export function Card({
  children,
  className = '',
  onClick,
  style,
}: {
  children: ReactNode
  className?: string
  onClick?: () => void
  style?: React.CSSProperties
}) {
  return (
    <div
      className={`card ${onClick ? 'tappable' : ''} ${className}`}
      onClick={onClick}
      style={style}
    >
      {children}
    </div>
  )
}

export function Section({
  title,
  action,
  children,
  style,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  style?: React.CSSProperties
}) {
  return (
    <section className="section" style={style}>
      {(title || action) && (
        <div className="section-head">
          <div className="section-title">{title}</div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function PageHead({
  title,
  sub,
  right,
  left,
}: {
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  left?: ReactNode
}) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className={`page-head ${scrolled ? 'scrolled' : ''}`}>
      <div className="page-head-row">
        {left}
        <div className="grow">
          <h1 className="page-title">{title}</h1>
          {sub && <div className="page-sub">{sub}</div>}
        </div>
        {right}
      </div>
    </header>
  )
}

/* ═══════════════════════════ 按钮 ═══════════════════════════ */

type BtnProps = {
  children: ReactNode
  onClick?: () => void
  variant?: 'default' | 'primary' | 'green' | 'violet' | 'ghost' | 'quiet'
  size?: 'sm' | 'md' | 'lg'
  block?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}

export function Btn({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  block,
  disabled,
  type = 'button',
  className = '',
}: BtnProps) {
  const v =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'green'
        ? 'btn-green'
        : variant === 'violet'
          ? 'btn-violet'
          : variant === 'ghost'
            ? 'btn-ghost'
            : variant === 'quiet'
              ? 'btn-quiet'
              : ''
  const s = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : ''
  return (
    <button
      type={type}
      className={`btn ${v} ${s} ${block ? 'btn-block' : ''} ${className}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export function IconBtn({
  children,
  onClick,
  label,
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  label?: string
  className?: string
}) {
  return (
    <button className={`icon-btn ${className}`} onClick={onClick} aria-label={label} type="button">
      {children}
    </button>
  )
}

/* ═══════════════════════════ 表单 ═══════════════════════════ */

export function Field({
  label,
  children,
  hint,
}: {
  label?: ReactNode
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <div className="field">
      {label && <label className="field-label">{label}</label>}
      {children}
      {hint && <div className="tiny mute">{hint}</div>}
    </div>
  )
}

export function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
  suffix,
  icon,
  inputMode,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  suffix?: ReactNode
  icon?: ReactNode
  inputMode?: 'text' | 'decimal' | 'numeric' | 'search' | 'email' | 'url'
  autoFocus?: boolean
}) {
  return (
    <div className="input-wrap">
      {icon}
      <input
        value={value}
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  )
}

/** 大号数字步进器（重量 / 次数 / 克数） */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  suffix,
  decimals = 0,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  suffix?: string
  decimals?: number
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(value ? String(value) : ''), [value])

  const commit = (raw: string) => {
    const n = parseFloat(raw.replace(/[^\d.]/g, ''))
    if (Number.isFinite(n)) onChange(clamp(n, min, max))
    else onChange(min)
  }
  const bump = (dir: 1 | -1) => {
    const next = clamp(round((value || 0) + dir * step, decimals), min, max)
    onChange(next)
  }

  return (
    <div className="stepper">
      <button type="button" onClick={() => bump(-1)} aria-label="减少">
        <Minus size={18} />
      </button>
      <input
        value={text}
        inputMode="decimal"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => commit(text)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {suffix && <span className="tiny mute" style={{ marginRight: 4 }}>{suffix}</span>}
      <button type="button" onClick={() => bump(1)} aria-label="增加">
        <Plus size={18} />
      </button>
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="row wrap gap8" style={{ overflowX: 'auto', paddingBottom: 2 }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`chip ${value === o.value ? 'active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ═══════════════════════════ 底部弹层 ═══════════════════════════ */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  right,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  right?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          <div className="row gap8">
            {right}
            <IconBtn onClick={onClose} label="关闭">
              <X size={18} />
            </IconBtn>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}

/** 通用确认弹层 */
export function ConfirmSheet({
  open,
  title,
  desc,
  okText = '确定',
  danger,
  onOk,
  onClose,
}: {
  open: boolean
  title: string
  desc?: ReactNode
  okText?: string
  danger?: boolean
  onOk: () => void
  onClose: () => void
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Btn block variant="quiet" onClick={onClose}>
            取消
          </Btn>
          <Btn
            block
            variant={danger ? 'default' : 'primary'}
            onClick={() => {
              onOk()
              onClose()
            }}
          >
            {okText}
          </Btn>
        </>
      }
    >
      {desc && <div className="small muted" style={{ lineHeight: 1.6 }}>{desc}</div>}
    </Sheet>
  )
}

/* ═══════════════════════════ 反馈 ═══════════════════════════ */

const ToastCtx = createContext<(msg: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ id: number; text: string } | null>(null)
  const timer = useRef<number | null>(null)

  const show = useCallback((text: string) => {
    setMsg({ id: Date.now(), text })
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 2200)
  }, [])

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && createPortal(
        <div className="toast" key={msg.id}>{msg.text}</div>,
        document.body,
      )}
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

/* ═══════════════════════════ 数据展示 ═══════════════════════════ */

/** 环形进度 */
export function Ring({
  value,
  size = 120,
  stroke = 10,
  color = 'var(--brand)',
  track = 'var(--surface-2)',
  children,
  cap = 100,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  track?: string
  children?: ReactNode
  cap?: number
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const ratio = Math.max(0, Math.min(1, value / cap))
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function Progress({
  value,
  cap = 100,
  color = 'var(--brand)',
  thin,
}: {
  value: number
  cap?: number
  color?: string
  thin?: boolean
}) {
  const p = cap > 0 ? Math.max(0, Math.min(100, (value / cap) * 100)) : 0
  return (
    <div className={`bar ${thin ? 'thin' : ''}`}>
      <i style={{ width: `${p}%`, background: color }} />
    </div>
  )
}

export function Stat({
  label,
  value,
  unit,
  tone,
  align = 'left',
  sub,
}: {
  label: ReactNode
  value: ReactNode
  unit?: string
  tone?: string
  align?: 'left' | 'center'
  sub?: ReactNode
}) {
  return (
    <div style={{ textAlign: align }}>
      <div className="stat-label">{label}</div>
      <div className="stat-value num" style={tone ? { color: tone } : undefined}>
        {value}
        {unit && <span className="stat-unit">{unit}</span>}
      </div>
      {sub && <div className="tiny mute" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

export function Empty({
  icon,
  title,
  desc,
  action,
}: {
  icon?: ReactNode
  title: string
  desc?: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <div className="empty-title">{title}</div>
      {desc && <div className="empty-desc">{desc}</div>}
      {action}
    </div>
  )
}

export function Pill({
  children,
  tone,
  lg,
}: {
  children: ReactNode
  tone?: 'brand' | 'green' | 'blue' | 'violet' | 'yellow' | 'red'
  lg?: boolean
}) {
  return <span className={`pill ${tone ?? ''} ${lg ? 'lg' : ''}`}>{children}</span>
}

/* ═══════════════════════════ 日期切换 ═══════════════════════════ */

/** 顶部「‹ 今天 ›」日期切换 */
export function DateNav({
  date,
  onChange,
  label,
  right,
}: {
  date: string
  onChange: (d: string) => void
  label: string
  right?: ReactNode
}) {
  const id = useId()
  return (
    <div className="row between" style={{ padding: '4px 0 10px' }} id={id}>
      <div className="row gap8">
        <IconBtn label="前一天" onClick={() => onChange(shift(date, -1))}>
          <ChevronLeft size={18} />
        </IconBtn>
        <div style={{ minWidth: 96, textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 650 }}>{label}</div>
        </div>
        <IconBtn label="后一天" onClick={() => onChange(shift(date, 1))}>
          <ChevronRight size={18} />
        </IconBtn>
      </div>
      {right}
    </div>
  )
}

function shift(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/* ═══════════════════════════ 工具 ═══════════════════════════ */

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function round(n: number, decimals = 0): number {
  const f = Math.pow(10, decimals)
  return Math.round(n * f) / f
}

export function Checkbox({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      className={`set-check ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
    >
      {checked && <Check size={20} />}
    </button>
  )
}

/** 简单 Tab 栏（页面内切换） */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="row gap8" style={{ overflowX: 'auto', paddingBottom: 2 }}>
      {tabs.map((t) => (
        <button
          key={t.value}
          className={`chip ${value === t.value ? 'active' : ''}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function useMemoized<T>(fn: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(fn, deps)
}
