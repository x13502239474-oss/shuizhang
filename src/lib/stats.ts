import type { ContactRecord } from '../types'

export interface YearTotals {
  outCents: number
  inCents: number
  netCents: number
  outCount: number
  inCount: number
  count: number
  persons: number
}

export function totalsOf(records: ContactRecord[]): YearTotals {
  let outCents = 0
  let inCents = 0
  let outCount = 0
  let inCount = 0
  const persons = new Set<string>()
  for (const r of records) {
    persons.add(r.personId)
    const amt = r.amountCents ?? 0
    if (r.direction === 'out') {
      outCents += amt
      outCount += 1
    } else {
      inCents += amt
      inCount += 1
    }
  }
  return {
    outCents,
    inCents,
    netCents: outCents - inCents,
    outCount,
    inCount,
    count: records.length,
    persons: persons.size,
  }
}

export function filterByYear(records: ContactRecord[], year: number | 'all'): ContactRecord[] {
  if (year === 'all') return records
  return records.filter((r) => (r.date || '').startsWith(String(year)))
}

export function yearsOf(records: ContactRecord[]): number[] {
  const set = new Set<number>()
  for (const r of records) {
    const y = Number((r.date || '').slice(0, 4))
    if (y) set.add(y)
  }
  return Array.from(set).sort((a, b) => b - a)
}

export interface EventStat {
  name: string
  outCents: number
  inCents: number
  count: number
}

export function byEventType(records: ContactRecord[]): EventStat[] {
  const map = new Map<string, EventStat>()
  for (const r of records) {
    const key = r.eventType || '其他'
    const item = map.get(key) ?? { name: key, outCents: 0, inCents: 0, count: 0 }
    if (r.direction === 'out') item.outCents += r.amountCents ?? 0
    else item.inCents += r.amountCents ?? 0
    item.count += 1
    map.set(key, item)
  }
  return Array.from(map.values()).sort((a, b) => b.outCents + b.inCents - (a.outCents + a.inCents))
}

export interface PersonStat {
  personId: string
  name: string
  outCents: number
  inCents: number
  count: number
  lastDate: string
}

export function byPerson(records: ContactRecord[]): PersonStat[] {
  const map = new Map<string, PersonStat>()
  for (const r of records) {
    const item = map.get(r.personId) ?? {
      personId: r.personId,
      name: r.personName,
      outCents: 0,
      inCents: 0,
      count: 0,
      lastDate: '',
    }
    if (r.direction === 'out') item.outCents += r.amountCents ?? 0
    else item.inCents += r.amountCents ?? 0
    item.count += 1
    if ((r.date || '') > item.lastDate) item.lastDate = r.date
    item.name = r.personName || item.name
    map.set(r.personId, item)
  }
  return Array.from(map.values())
}

export interface YearPoint {
  year: number
  outCents: number
  inCents: number
  count: number
}

export function yearlyTrend(records: ContactRecord[]): YearPoint[] {
  const map = new Map<number, YearPoint>()
  for (const r of records) {
    const y = Number((r.date || '').slice(0, 4))
    if (!y) continue
    const item = map.get(y) ?? { year: y, outCents: 0, inCents: 0, count: 0 }
    if (r.direction === 'out') item.outCents += r.amountCents ?? 0
    else item.inCents += r.amountCents ?? 0
    item.count += 1
    map.set(y, item)
  }
  return Array.from(map.values()).sort((a, b) => a.year - b.year)
}

/** 单个人物的往来统计 */
export function personStats(records: ContactRecord[]) {
  const t = totalsOf(records)
  const withAmount = records.filter((r) => (r.amountCents ?? 0) > 0)
  const avg = withAmount.length
    ? Math.round(withAmount.reduce((s, r) => s + (r.amountCents ?? 0), 0) / withAmount.length)
    : 0
  const sorted = [...records].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  return {
    ...t,
    avgCents: avg,
    lastDate: sorted[0]?.date ?? '',
    recent: sorted.slice(0, 3),
    byEvent: byEventType(records),
  }
}
