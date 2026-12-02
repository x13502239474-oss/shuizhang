import { db } from '../db/db'
import type { ContactRecord, ImportBatch, Person } from '../types'
import { download } from './utils'
import { formatAmount } from './money'

export const BACKUP_VERSION = 1

export interface BackupFile {
  app: 'shuizhang'
  version: number
  exportedAt: string
  counts: Record<string, number>
  data: {
    persons: unknown[]
    families: unknown[]
    records: unknown[]
    eventTypes: unknown[]
    reminders: unknown[]
    settings: unknown[]
    batches: unknown[]
  }
}

export async function buildBackup(): Promise<BackupFile> {
  const [persons, families, records, eventTypes, reminders, settings, batches] = await Promise.all([
    db.persons.toArray(),
    db.families.toArray(),
    db.records.toArray(),
    db.eventTypes.toArray(),
    db.reminders.toArray(),
    db.settings.toArray(),
    db.batches.toArray(),
  ])
  return {
    app: 'shuizhang',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    counts: {
      persons: persons.length,
      records: records.length,
      families: families.length,
      eventTypes: eventTypes.length,
      reminders: reminders.length,
      batches: batches.length,
    },
    data: { persons, families, records, eventTypes, reminders, settings, batches },
  }
}

export async function downloadBackup() {
  const b = await buildBackup()
  const stamp = new Date().toISOString().slice(0, 10)
  download(`随账备份-${stamp}.json`, JSON.stringify(b, null, 2))
  await db.settings.put({ key: 'lastBackupAt', value: Date.now() })
  return b
}

export type RestoreMode = 'replace' | 'merge'

export interface RestoreResult {
  persons: number
  records: number
  families: number
  eventTypes: number
  reminders: number
  batches: number
  skipped: number
}

/** 从备份文件恢复。replace=清空后覆盖，merge=按 id 去重合并 */
export async function restoreBackup(json: BackupFile, mode: RestoreMode): Promise<RestoreResult> {
  if (!json || json.app !== 'shuizhang' || !json.data) {
    throw new Error('这不是有效的随账备份文件')
  }
  const d = json.data
  const res: RestoreResult = {
    persons: 0, records: 0, families: 0, eventTypes: 0, reminders: 0, batches: 0, skipped: 0,
  }

  await db.transaction('rw', [db.persons, db.families, db.records, db.eventTypes, db.reminders, db.batches], async () => {
    if (mode === 'replace') {
      await Promise.all([
        db.persons.clear(), db.families.clear(), db.records.clear(),
        db.eventTypes.clear(), db.reminders.clear(), db.batches.clear(),
      ])
    }
    const putAll = async <T extends { id: string }>(
      table: any, items: T[], counter: keyof RestoreResult,
    ) => {
      for (const it of items) {
        if (!it || !it.id) { res.skipped++; continue }
        if (mode === 'merge') {
          const exists = await table.get(it.id)
          if (exists) { res.skipped++; continue }
        }
        await table.put(it)
        ;(res[counter] as number) += 1
      }
    }
    await putAll(db.families, (d.families ?? []) as any[], 'families')
    await putAll(db.eventTypes, (d.eventTypes ?? []) as any[], 'eventTypes')
    await putAll(db.persons, (d.persons ?? []) as any[], 'persons')
    await putAll(db.records, (d.records ?? []) as any[], 'records')
    await putAll(db.reminders, (d.reminders ?? []) as any[], 'reminders')
    await putAll(db.batches, (d.batches ?? []) as any[], 'batches')
  })

  // 设置不覆盖应用元信息
  for (const s of d.settings ?? []) {
    const item = s as { key?: string }
    if (!item?.key || item.key === 'app') continue
    if (mode === 'merge') {
      const exists = await db.settings.get(item.key)
      if (exists) continue
    }
    await db.settings.put(s as any)
  }
  return res
}

/* ---------------- CSV 导出 ---------------- */

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(',')]
  for (const r of rows) lines.push(r.map(csvCell).join(','))
  // BOM 便于 Excel 正确识别 UTF-8
  return '\ufeff' + lines.join('\r\n')
}

export async function exportRecordsCsv() {
  const [records, persons] = await Promise.all([db.records.toArray(), db.persons.toArray()])
  const pmap = new Map(persons.map((p) => [p.id, p]))
  const headers = ['姓名', '亲属关系', '关系类别', '日期', '送出/收到', '事件类型', '事由', '金额(元)', '备注', '记录创建时间']
  const rows = records
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .map((r: ContactRecord) => {
      const p = pmap.get(r.personId)
      return [
        r.personName,
        r.relationSnapshot || p?.kinship || '',
        p?.relationCategory || '',
        r.date,
        r.direction === 'out' ? '我送出' : '我收到',
        r.eventType,
        r.reason || '',
        r.amountCents !== null && r.amountCents !== undefined ? formatAmount(r.amountCents) : '',
        r.note || '',
        new Date(r.createdAt).toLocaleString('zh-CN'),
      ]
    })
  download(`随账-人情记录-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8')
}

export async function exportPersonsCsv() {
  const [persons, families, records] = await Promise.all([
    db.persons.toArray(), db.families.toArray(), db.records.toArray(),
  ])
  const fmap = new Map(families.map((f) => [f.id, f.name]))
  const stat = new Map<string, { out: number; inn: number; count: number; last: string }>()
  for (const r of records) {
    const s = stat.get(r.personId) ?? { out: 0, inn: 0, count: 0, last: '' }
    if (r.direction === 'out') s.out += r.amountCents ?? 0
    else s.inn += r.amountCents ?? 0
    s.count += 1
    if ((r.date || '') > s.last) s.last = r.date
    stat.set(r.personId, s)
  }
  const headers = ['姓名', '性别', '关系类别', '亲属关系', '家庭分组', '手机', '地区', '单位', '标签', '备注', '往来次数', '送出(元)', '收到(元)', '最近往来']
  const rows = persons.map((p: Person) => {
    const s = stat.get(p.id) ?? { out: 0, inn: 0, count: 0, last: '' }
    return [
      p.name,
      p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '',
      p.relationCategory,
      p.kinship || '',
      p.familyGroupId ? fmap.get(p.familyGroupId) || '' : '',
      p.phone || '',
      p.region || '',
      p.workplace || '',
      (p.tags ?? []).join(' / '),
      p.note || '',
      s.count,
      formatAmount(s.out),
      formatAmount(s.inn),
      s.last,
    ]
  })
  download(`随账-人物档案-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8')
}

export async function clearAllData() {
  await db.transaction('rw', [db.persons, db.families, db.records, db.eventTypes, db.reminders, db.batches, db.settings], async () => {
    await Promise.all([
      db.persons.clear(), db.records.clear(), db.reminders.clear(),
      db.batches.clear(), db.families.clear(), db.eventTypes.clear(), db.settings.clear(),
    ])
  })
}

export type { ImportBatch }
