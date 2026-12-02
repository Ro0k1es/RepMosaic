import { useId } from 'react'

/* ═══════════════════════════ 折线图（体重 / 热量趋势） ═══════════════════════════ */

export interface LinePoint {
  label: string
  value: number | null
}

export function LineChart({
  points,
  height = 120,
  color = 'var(--brand)',
  unit = '',
  showArea = true,
  showLast = true,
}: {
  points: LinePoint[]
  height?: number
  color?: string
  unit?: string
  showArea?: boolean
  showLast?: boolean
}) {
  const uid = useId().replace(/[:]/g, '')
  const valid = points.map((p, i) => ({ ...p, i })).filter((p) => p.value != null) as {
    label: string
    value: number
    i: number
  }[]
  if (valid.length < 2) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-mute)',
          fontSize: 13,
        }}
      >
        数据不够，至少记录 2 次
      </div>
    )
  }

  const W = 320
  const H = height
  const padX = 6
  const padY = 16
  const values = valid.map((v) => v.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || Math.max(1, max * 0.05)
  const lo = min - span * 0.25
  const hi = max + span * 0.25

  const x = (i: number) => padX + (i / (points.length - 1)) * (W - padX * 2)
  const y = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (H - padY * 2)

  const path = valid.map((p, k) => `${k === 0 ? 'M' : 'L'}${x(p.i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${path} L${x(valid[valid.length - 1].i).toFixed(1)},${H - padY} L${x(valid[0].i).toFixed(1)},${H - padY} Z`
  const last = valid[valid.length - 1]

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" style={{ height }} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {showArea && <path d={area} fill={`url(#g${uid})`} />}
        <path d={path} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        {valid.map((p) => (
          <circle key={p.i} cx={x(p.i)} cy={y(p.value)} r={2.6} fill={color} />
        ))}
        {showLast && <circle cx={x(last.i)} cy={y(last.value)} r={5} fill={color} opacity={0.25} />}
      </svg>
      <div
        style={{
          position: 'absolute',
          right: 2,
          top: 0,
          fontSize: 11,
          color: 'var(--text-mute)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {fmtNum(max)}
        {unit}
      </div>
      <div
        style={{
          position: 'absolute',
          right: 2,
          bottom: 0,
          fontSize: 11,
          color: 'var(--text-mute)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {fmtNum(min)}
        {unit}
      </div>
    </div>
  )
}

/* ═══════════════════════════ 柱状图（近 7 天热量） ═══════════════════════════ */

export interface BarDatum {
  label: string
  value: number
  highlight?: boolean
}

export function BarChart({
  data,
  height = 100,
  target,
  color = 'var(--brand)',
  selectedIndex,
  onSelect,
}: {
  data: BarDatum[]
  height?: number
  target?: number
  color?: string
  selectedIndex?: number
  onSelect?: (index: number) => void
}) {
  const max = Math.max(target ?? 0, ...data.map((d) => d.value), 1)
  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 6,
          height,
          position: 'relative',
        }}
      >
        {target != null && target > 0 && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${(target / max) * 100}%`,
              borderTop: '1px dashed var(--border-strong)',
              height: 0,
              pointerEvents: 'none',
            }}
          />
        )}
        {data.map((d, i) => {
          const h = Math.max(4, (d.value / max) * height)
          const active = selectedIndex != null ? i === selectedIndex : d.highlight
          const inner = (
            <div
              className="chart-bar"
              style={{
                width: '100%',
                height: h,
                borderRadius: 6,
                background: active
                  ? `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 55%, transparent))`
                  : 'var(--surface-3)',
                transitionDelay: `${i * 20}ms`,
              }}
              title={`${d.label} ${Math.round(d.value)}`}
            />
          )
          return onSelect ? (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`查看 ${d.label} 记录`}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                height,
              }}
            >
              {inner}
            </button>
          ) : (
            <div
              key={i}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                height,
              }}
            >
              {inner}
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        {data.map((d, i) => {
          const active = selectedIndex != null ? i === selectedIndex : d.highlight
          return (
            <div
              key={i}
              style={{
                flex: 1,
                textAlign: 'center',
                fontSize: 10.5,
                color: active ? 'var(--text)' : 'var(--text-mute)',
                fontWeight: active ? 700 : 500,
              }}
            >
              {d.label}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ═══════════════════════════ 宏量营养条 ═══════════════════════════ */

export function MacroBar({
  protein,
  carbs,
  fat,
  height = 10,
}: {
  protein: number
  carbs: number
  fat: number
  height?: number
}) {
  const pK = protein * 4
  const cK = carbs * 4
  const fK = fat * 9
  const total = pK + cK + fK || 1
  return (
    <div style={{ display: 'flex', height, borderRadius: 99, overflow: 'hidden', background: 'var(--surface-2)' }}>
      <div style={{ width: `${(pK / total) * 100}%`, background: 'var(--green)' }} />
      <div style={{ width: `${(cK / total) * 100}%`, background: 'var(--blue)' }} />
      <div style={{ width: `${(fK / total) * 100}%`, background: 'var(--yellow)' }} />
    </div>
  )
}

/* ═══════════════════════════ 迷你分项环（建议页评分） ═══════════════════════════ */

export function MiniRing({
  value,
  size = 54,
  stroke = 5,
  color = 'var(--brand)',
  label,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  label?: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const ratio = Math.max(0, Math.min(1, value / 100))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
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
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            fontWeight: 750,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {Math.round(value)}
        </div>
      </div>
      {label && <div style={{ fontSize: 11, color: 'var(--text-mute)' }}>{label}</div>}
    </div>
  )
}

/* ═══════════════════════════ 散点/矩形热力（训练日历） ═══════════════════════════ */

export function HeatStrip({
  days,
  values,
}: {
  days: string[]
  values: number[]
}) {
  const max = Math.max(...values, 1)
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {days.map((d, i) => {
        const v = values[i] ?? 0
        const a = v === 0 ? 0.06 : 0.25 + 0.75 * (v / max)
        return (
          <div
            key={d}
            title={`${d}: ${v}`}
            style={{
              flex: 1,
              height: 26,
              borderRadius: 5,
              background: `color-mix(in srgb, var(--brand) ${Math.round(a * 100)}%, transparent)`,
            }}
          />
        )
      })}
    </div>
  )
}

function fmtNum(n: number): string {
  return Math.abs(n) >= 100 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)
}
