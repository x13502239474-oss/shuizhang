/** 日期工具：统一使用 yyyy-MM-dd 字符串 */

export function todayISO(): string {
  return toISO(new Date())
}

export function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(iso: string): Date | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso.trim())
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

export function yearOf(iso: string): number | null {
  const m = /^(\d{4})/.exec(iso || '')
  return m ? Number(m[1]) : null
}

/** 2026-05-01 → 2026年5月1日 */
export function fmtDate(iso: string): string {
  const d = parseISO(iso)
  if (!d) return iso || '日期未定'
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

/** 2026-05-01 → 5月1日 */
export function fmtDateShort(iso: string): string {
  const d = parseISO(iso)
  if (!d) return iso || '—'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function fmtYearMonth(iso: string): string {
  const d = parseISO(iso)
  if (!d) return '—'
  return `${d.getFullYear()}年${d.getMonth() + 1}月`
}

export function weekdayCN(iso: string): string {
  const d = parseISO(iso)
  if (!d) return ''
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
}

/** 距今多久：今天 / 3天前 / 2个月前 / 3年前 */
export function fromNow(iso: string): string {
  const d = parseISO(iso)
  if (!d) return ''
  const diff = Date.now() - d.getTime()
  const day = 86400000
  if (diff < 0) {
    const ahead = Math.ceil(-diff / day)
    if (ahead <= 1) return '明天'
    if (ahead < 31) return `${ahead}天后`
    if (ahead < 365) return `${Math.round(ahead / 30)}个月后`
    return `${Math.round(ahead / 365)}年后`
  }
  if (diff < day) return '今天'
  const days = Math.floor(diff / day)
  if (days < 31) return `${days}天前`
  if (days < 365) return `${Math.max(1, Math.round(days / 30))}个月前`
  return `${Math.max(1, Math.round(days / 365))}年前`
}

export function daysInMonth(month: number, year?: number): number {
  const y = year ?? 2024
  return new Date(y, month, 0).getDate()
}

/** 距离下一次「某月某日」还有几天（0=今天） */
export function daysUntil(month: number, day: number, from = new Date()): number {
  const y = from.getFullYear()
  const make = (yy: number) => new Date(yy, month - 1, Math.min(day, daysInMonth(month, yy)))
  let target = make(y)
  const startOfToday = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  if (target < startOfToday) target = make(y + 1)
  return Math.round((target.getTime() - startOfToday.getTime()) / 86400000)
}

export function addYears(iso: string, n: number): string {
  const d = parseISO(iso)
  if (!d) return iso
  d.setFullYear(d.getFullYear() + n)
  return toISO(d)
}

export function compareDateDesc(a: string, b: string): number {
  return (b || '').localeCompare(a || '')
}
