/* ============================================================
 * Excel / CSV 导入
 * 支持 XLSX / XLS / CSV，自动识别表头并提供字段映射
 * ============================================================ */

import * as XLSX from 'xlsx'
import type { Direction, DraftRecord } from '../types'
import { cnNumeralToNumber } from './money'
import { toISO } from './date'
import { findEvent, findRelation } from './ledgerParser'

export type ImportField =
  | 'name' | 'relation' | 'date' | 'eventType' | 'reason'
  | 'amount' | 'direction' | 'note' | 'ignore'

export const IMPORT_FIELDS: { key: ImportField; label: string; required?: boolean }[] = [
  { key: 'name', label: '姓名', required: true },
  { key: 'relation', label: '亲属关系' },
  { key: 'date', label: '日期', required: true },
  { key: 'eventType', label: '事件类型' },
  { key: 'reason', label: '事由' },
  { key: 'amount', label: '金额' },
  { key: 'direction', label: '送出/收到' },
  { key: 'note', label: '备注' },
  { key: 'ignore', label: '忽略此列' },
]

export interface TableData {
  headers: string[]
  rows: (string | number | Date | null)[][]
  sheetName: string
  sheetNames: string[]
  /** 原始表格（用于切换 sheet） */
  workbook: XLSX.WorkBook
}

function decodeText(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buf)
  const bad = (utf8.match(/\uFFFD/g) || []).length
  if (bad > 3) {
    try {
      return new TextDecoder('gbk').decode(buf)
    } catch {
      return utf8
    }
  }
  return utf8
}

export async function readTable(file: File): Promise<TableData> {
  const isCsv = /\.csv$/i.test(file.name)
  let wb: XLSX.WorkBook
  if (isCsv) {
    const buf = await file.arrayBuffer()
    const text = decodeText(buf)
    wb = XLSX.read(text, { type: 'string', cellDates: true })
  } else {
    const buf = await file.arrayBuffer()
    wb = XLSX.read(buf, { type: 'array', cellDates: true })
  }
  return tableFromWorkbook(wb, wb.SheetNames[0])
}

export function tableFromWorkbook(wb: XLSX.WorkBook, sheetName: string): TableData {
  const ws = wb.Sheets[sheetName]
  const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: true, defval: '' } as any)
  // 找到第一行非空行作为表头
  let headerIdx = 0
  for (let i = 0; i < aoa.length; i++) {
    const row = aoa[i] || []
    if (row.filter((c) => String(c ?? '').trim() !== '').length >= 2) {
      headerIdx = i
      break
    }
  }
  const headerRow = (aoa[headerIdx] || []).map((c) => String(c ?? '').trim())
  const rows = aoa.slice(headerIdx + 1).filter((r) => (r || []).some((c) => String(c ?? '').trim() !== ''))
  return {
    headers: headerRow,
    rows,
    sheetName,
    sheetNames: wb.SheetNames,
    workbook: wb,
  }
}

/* ---------------- 表头自动识别 ---------------- */

const HEADER_HINTS: { field: ImportField; keys: string[] }[] = [
  { field: 'name', keys: ['姓名', '名字', '人名', '人员', '亲友', '对象', '称呼'] },
  { field: 'relation', keys: ['亲属关系', '关系', '称谓', '身份', '亲戚关系'] },
  { field: 'date', keys: ['发生时间', '日期', '时间', '年月日', '日子', '当天'] },
  { field: 'eventType', keys: ['事件类型', '事件', '类型', '事项', '类别', '礼由类别'] },
  { field: 'reason', keys: ['具体事由', '事由', '事由说明', '内容', '缘由', '原因'] },
  { field: 'amount', keys: ['礼金', '金额', '钱', '金额(元)', '礼金金额', '数额', '份子钱'] },
  { field: 'direction', keys: ['送出/收到', '送收', '方向', '收送', '收支', '往来方向', '出入'] },
  { field: 'note', keys: ['备注', '说明', '备注说明', '附注'] },
]

export function guessMapping(headers: string[]): ImportField[] {
  const used = new Set<ImportField>()
  return headers.map((h) => {
    const raw = (h || '').trim()
    if (!raw) return 'ignore'
    for (const { field, keys } of HEADER_HINTS) {
      if (used.has(field)) continue
      if (keys.some((k) => raw === k)) {
        used.add(field)
        return field
      }
    }
    for (const { field, keys } of HEADER_HINTS) {
      if (used.has(field)) continue
      if (keys.some((k) => raw.includes(k) || k.includes(raw))) {
        used.add(field)
        return field
      }
    }
    return 'ignore'
  })
}

/* ---------------- 单元格解析 ---------------- */

export function parseMoneyCell(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null
    return Math.round(v * 100)
  }
  const s = String(v).trim()
  if (!s) return null
  const num = s.replace(/[^\d.]/g, '')
  if (num && /\d/.test(num)) {
    const n = Number(num)
    if (Number.isFinite(n)) return Math.round(n * 100)
  }
  const cn = cnNumeralToNumber(s.replace(/[元块圆整\s]/g, ''))
  if (cn) return cn * 100
  return null
}

export function parseDateCell(v: unknown, fallbackYear?: number): { iso: string; issue?: string } {
  if (v === null || v === undefined || v === '') return { iso: '' }
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return { iso: '' }
    return { iso: toISO(v) }
  }
  if (typeof v === 'number') {
    if (v > 20000 && v < 60000) {
      const ms = Date.UTC(1899, 11, 30) + v * 86400000
      return { iso: toISO(new Date(ms)) }
    }
    if (v >= 19000101 && v <= 22001231) {
      const s = String(v)
      return { iso: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` }
    }
    return { iso: '' }
  }
  const s = String(v).trim()
  let m = /(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/.exec(s)
  if (m) return { iso: `${m[1]}-${pad(m[2])}-${pad(m[3])}` }
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s)
  if (m) return { iso: `${m[1]}-${m[2]}-${m[3]}` }
  m = /(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/.exec(s)
  if (m) {
    const y = fallbackYear ?? new Date().getFullYear()
    return { iso: `${y}-${pad(m[1])}-${pad(m[2])}`, issue: '原表缺少年份，已按当前年份推算' }
  }
  return { iso: '', issue: '日期无法识别' }
}

function pad(s: string) {
  return String(Number(s)).padStart(2, '0')
}

export function parseDirectionCell(v: unknown): { direction: Direction; assumed: boolean } {
  const s = String(v ?? '').trim()
  if (!s) return { direction: 'out', assumed: true }
  if (/收|入|进|来|收到|回礼给/.test(s) && !/送|出|付|给/.test(s)) return { direction: 'in', assumed: false }
  if (/收/.test(s) && /我收|收到|收礼/.test(s)) return { direction: 'in', assumed: false }
  if (/送|出|付|给|支/.test(s)) return { direction: 'out', assumed: false }
  return { direction: 'out', assumed: true }
}

/** 把表格行转换为解析草稿 */
export function buildDraftsFromTable(
  table: TableData,
  mapping: ImportField[],
  opts: { eventTypeNames?: string[]; fallbackYear?: number } = {},
): DraftRecord[] {
  const idx = (f: ImportField) => mapping.indexOf(f)
  const get = (row: (string | number | Date | null)[], f: ImportField) => {
    const i = idx(f)
    return i >= 0 ? row[i] : ''
  }
  const out: DraftRecord[] = []
  let n = 0
  for (const row of table.rows) {
    n += 1
    const name = String(get(row, 'name') ?? '').replace(/\s/g, '').trim()
    const relRaw = String(get(row, 'relation') ?? '').trim()
    const relHit = relRaw ? null : findRelation(String(get(row, 'reason') ?? ''))
    const relation = relRaw || relHit?.label || ''
    const dateRes = parseDateCell(get(row, 'date'), opts.fallbackYear)
    const evRaw = String(get(row, 'eventType') ?? '').trim()
    const reasonRaw = String(get(row, 'reason') ?? '').trim()
    const evFromReason = findEvent(`${evRaw} ${reasonRaw}`)
    let eventType = evRaw
    if (!eventType || (opts.eventTypeNames && !opts.eventTypeNames.includes(eventType) && evFromReason)) {
      eventType = evFromReason?.name ?? (evRaw || '其他')
    }
    const amountCents = parseMoneyCell(get(row, 'amount'))
    const dir = parseDirectionCell(get(row, 'direction'))
    const note = String(get(row, 'note') ?? '').trim()
    // 事由：优先「事由」列；若为空且「事件」列是更完整的描述，则保留其原文
    const reasonText =
      reasonRaw ||
      (evFromReason && evRaw && evRaw.length > evFromReason.keyword.length + 1 ? evRaw : '')
    const issues: string[] = []
    if (!name) issues.push('缺少姓名')
    if (dateRes.issue) issues.push(dateRes.issue)
    if (!dateRes.iso) issues.push('缺少日期，请补填')
    if (amountCents === null) issues.push('未填写金额')

    out.push({
      id: `x${Date.now().toString(36)}${n}`,
      raw: [name, relation, dateRes.iso, eventType, reasonText, amountCents !== null ? `¥${amountCents / 100}` : '', note]
        .filter(Boolean)
        .join(' '),
      name,
      relation,
      date: dateRes.iso,
      eventType,
      reason: reasonText,
      amountCents,
      direction: dir.direction,
      note,
      issues,
      unparsed: '',
      manual: {},
      auto: {
        name, relation, date: dateRes.iso, eventType,
        reason: reasonText, amountCents, direction: dir.direction,
      },
      matchState: 'none',
      matchPersonId: null,
      valid: !!name,
      directionAssumed: dir.assumed,
    })
  }
  return out
}
