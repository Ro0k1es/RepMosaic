/** 日期工具：全部使用本地时区的 YYYY-MM-DD 字符串，避免 UTC 偏移问题。 */

export function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayStr(): string {
  return toDateStr(new Date())
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

export function diffDays(a: string, b: string): number {
  const ms = parseDate(a).getTime() - parseDate(b).getTime()
  return Math.round(ms / 86400000)
}

/** 最近 n 天（含今天），升序 */
export function lastNDates(n: number, end = todayStr()): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) out.push(addDays(end, -i))
  return out
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function weekdayCN(s: string): string {
  return WEEKDAYS[parseDate(s).getDay()]
}

export function fmtDateCN(s: string): string {
  const d = parseDate(s)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function fmtDateFull(s: string): string {
  const d = parseDate(s)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdayCN(s)}`
}

/** 今天 / 昨天 / 3天前 / 12月1日 */
export function relativeDay(s: string): string {
  const n = diffDays(todayStr(), s)
  if (n === 0) return '今天'
  if (n === 1) return '昨天'
  if (n === 2) return '前天'
  if (n > 0 && n < 7) return `${n} 天前`
  return fmtDateCN(s)
}

export function isToday(s: string): boolean {
  return s === todayStr()
}

export function fmtTime(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 周一为一周起点 */
export function startOfWeek(s = todayStr()): string {
  const d = parseDate(s)
  const day = d.getDay()
  const offset = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + offset)
  return toDateStr(d)
}

export function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function fmtMinutes(min: number): string {
  if (min < 60) return `${Math.round(min)} 分钟`
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`
}

/** 距离本地下一个零点还有多少毫秒（用于跨零点自动刷新日期） */
export function msUntilMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50)
  return Math.max(1000, next.getTime() - now.getTime())
}
