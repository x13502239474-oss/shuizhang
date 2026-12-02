import { db, refreshPersonLastContact } from '../db/db'
import type { ContactRecord, DraftRecord, ImportBatch, Person } from '../types'
import { uid } from './utils'
import { todayISO } from './date'
import { KINSHIP_OPTIONS } from '../types'

/** 根据亲属称谓粗略归类（仅用于新建人物时的默认值，可随时改） */
export function guessCategory(kinship: string): string {
  const k = kinship || ''
  if (!k) return '待分类'
  if (['父亲', '母亲', '爷爷', '奶奶', '外公', '外婆', '儿子', '女儿', '兄弟', '姐妹', '哥哥', '姐姐', '弟弟', '妹妹'].includes(k))
    return '直系亲属'
  if (KINSHIP_OPTIONS.includes(k)) return '旁系亲属'
  if (['岳父', '岳母', '公公', '婆婆', '连襟', '妯娌', '女婿', '儿媳'].includes(k)) return '姻亲'
  return '待分类'
}

export interface CommitOptions {
  source: ImportBatch['source']
  label?: string
  /** 若人物未匹配且用户允许新建，则自动创建；默认 true */
  createMissingPersons?: boolean
}

export interface CommitResult {
  batchId: string
  recordIds: string[]
  personIds: string[]
  createdPersons: number
  records: number
}

/**
 * 导入落库：只在用户确认后调用。
 * 所有写入都带 batchId，便于整批撤销。
 */
export async function commitImport(drafts: DraftRecord[], opts: CommitOptions): Promise<CommitResult> {
  const batchId = uid()
  const now = Date.now()
  const valid = drafts.filter((d) => !d.skip && d.valid !== false && d.name && d.date)
  const createdPersonIds: string[] = []
  const recordIds: string[] = []
  const nameToPerson = new Map<string, string>()

  await db.transaction('rw', [db.persons, db.records, db.batches], async () => {
    for (const d of valid) {
      let personId = d.matchPersonId || null
      if (!personId) {
        const key = d.name.trim()
        const existingNew = nameToPerson.get(key)
        if (existingNew) {
          personId = existingNew
        } else {
          const same = await db.persons.where('name').equals(key).toArray()
          if (same.length === 1) {
            personId = same[0].id
          } else if (same.length > 1) {
            // 同名多人：不自动合并，跳过等待人工指定
            continue
          } else {
            const p: Person = {
              id: uid(),
              name: key,
              kinship: d.relation || '',
              relationCategory: guessCategory(d.relation),
              createdAt: now,
              lastContactAt: null,
            }
            await db.persons.add(p)
            createdPersonIds.push(p.id)
            personId = p.id
            nameToPerson.set(key, p.id)
          }
        }
      }
      const rec: ContactRecord = {
        id: uid(),
        personId: personId!,
        personName: d.name.trim(),
        relationSnapshot: d.relation || '',
        direction: d.direction,
        eventType: d.eventType || '其他',
        date: d.date || todayISO(),
        reason: d.reason || '',
        amountCents: d.amountCents ?? null,
        note: d.note || '',
        imageRef: d.sourceImage,
        batchId,
        createdAt: now,
      }
      await db.records.add(rec)
      recordIds.push(rec.id)
    }

    const batch: ImportBatch = {
      id: batchId,
      createdAt: now,
      source: opts.source,
      label: opts.label,
      recordIds,
      personIds: createdPersonIds,
      stats: {
        newPersons: createdPersonIds.length,
        matchedPersons: valid.filter((d) => d.matchPersonId).length,
        pendingPersons: drafts.filter((d) => !d.skip && d.matchState !== 'matched' && d.matchState !== 'new').length,
        total: drafts.length,
        valid: valid.length,
        duplicates: drafts.filter((d) => d.duplicateOf && !d.skip).length,
        outCents: valid.filter((d) => d.direction === 'out').reduce((s, d) => s + (d.amountCents ?? 0), 0),
        inCents: valid.filter((d) => d.direction === 'in').reduce((s, d) => s + (d.amountCents ?? 0), 0),
      },
    }
    await db.batches.add(batch)
  })

  const personSet = new Set<string>()
  for (const id of recordIds) {
    const r = await db.records.get(id)
    if (r) personSet.add(r.personId)
  }
  for (const pid of personSet) await refreshPersonLastContact(pid)

  return {
    batchId,
    recordIds,
    personIds: Array.from(personSet),
    createdPersons: createdPersonIds.length,
    records: recordIds.length,
  }
}

/** 撤销整批导入：只删除该批次新增的数据 */
export async function undoBatch(batchId: string) {
  const batch = await db.batches.get(batchId)
  if (!batch) throw new Error('找不到该导入批次')
  let removedRecords = 0
  let removedPersons = 0
  const touched = new Set<string>()

  await db.transaction('rw', [db.persons, db.records, db.batches], async () => {
    for (const rid of batch.recordIds) {
      const rec = await db.records.get(rid)
      if (!rec) continue
      // 只删属于该批次的记录
      if (rec.batchId && rec.batchId !== batchId) continue
      touched.add(rec.personId)
      await db.records.delete(rid)
      removedRecords += 1
    }
    for (const pid of batch.personIds) {
      const remain = await db.records.where('personId').equals(pid).count()
      if (remain === 0) {
        await db.persons.delete(pid)
        removedPersons += 1
      }
    }
    await db.batches.delete(batchId)
  })

  for (const pid of touched) {
    const still = await db.persons.get(pid)
    if (still) await refreshPersonLastContact(pid)
  }
  return { removedRecords, removedPersons }
}

/* ---------------- 单条记录 ---------------- */

export async function saveRecord(input: Partial<ContactRecord> & { personId: string; date: string }): Promise<ContactRecord> {
  const now = Date.now()
  if (input.id) {
    const old = await db.records.get(input.id)
    if (!old) throw new Error('记录不存在')
    const next: ContactRecord = { ...old, ...input, updatedAt: now } as ContactRecord
    await db.records.put(next)
    await refreshPersonLastContact(next.personId)
    if (old.personId !== next.personId) await refreshPersonLastContact(old.personId)
    return next
  }
  const person = await db.persons.get(input.personId)
  const rec: ContactRecord = {
    id: uid(),
    personId: input.personId,
    personName: input.personName || person?.name || '',
    relationSnapshot: input.relationSnapshot ?? person?.kinship ?? '',
    direction: input.direction ?? 'out',
    eventType: input.eventType || '其他',
    date: input.date,
    reason: input.reason || '',
    amountCents: input.amountCents ?? null,
    giftText: input.giftText || '',
    note: input.note || '',
    batchId: null,
    createdAt: now,
  }
  await db.records.add(rec)
  await refreshPersonLastContact(rec.personId)
  return rec
}

export async function deleteRecord(id: string) {
  const rec = await db.records.get(id)
  if (!rec) return
  await db.records.delete(id)
  await refreshPersonLastContact(rec.personId)
}

/* ---------------- 人物 ---------------- */

export async function savePerson(input: Partial<Person> & { name: string }): Promise<Person> {
  if (input.id) {
    const old = await db.persons.get(input.id)
    if (!old) throw new Error('人物不存在')
    const next = { ...old, ...input } as Person
    await db.persons.put(next)
    return next
  }
  const p: Person = {
    id: uid(),
    name: input.name.trim(),
    gender: input.gender ?? '',
    phone: input.phone || '',
    kinship: input.kinship || '',
    relationCategory: input.relationCategory || '待分类',
    familyGroupId: input.familyGroupId ?? null,
    tags: input.tags ?? [],
    region: input.region || '',
    workplace: input.workplace || '',
    note: input.note || '',
    archived: false,
    createdAt: Date.now(),
    lastContactAt: null,
  }
  await db.persons.add(p)
  return p
}

/** 删除人物：有记录时禁止物理删除，只允许归档 */
export async function deletePersonSafe(id: string): Promise<{ ok: boolean; reason?: string; archived?: boolean }> {
  const count = await db.records.where('personId').equals(id).count()
  if (count > 0) {
    await db.persons.update(id, { archived: true })
    return { ok: true, archived: true, reason: `该人物有 ${count} 条往来记录，已改为归档` }
  }
  await db.persons.delete(id)
  return { ok: true, archived: false }
}
