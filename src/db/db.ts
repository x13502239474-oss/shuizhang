import Dexie, { type Table } from 'dexie'
import type {
  Person, Family, ContactRecord, EventType, Reminder, Setting, ImportBatch,
} from '../types'
import { uid } from '../lib/utils'

export const DEFAULT_EVENT_TYPES = [
  '婚礼', '订婚', '生育', '满月', '百日', '周岁', '生日', '祝寿',
  '乔迁', '丧葬', '探病', '升学', '升职', '节日', '其他',
]

export const DEFAULT_FAMILIES = ['父亲家族', '母亲家族', '配偶家族', '朋友', '同事']

export class ShuizhangDB extends Dexie {
  persons!: Table<Person, string>
  families!: Table<Family, string>
  records!: Table<ContactRecord, string>
  eventTypes!: Table<EventType, string>
  reminders!: Table<Reminder, string>
  settings!: Table<Setting, string>
  batches!: Table<ImportBatch, string>

  constructor() {
    super('shuizhang')

    this.version(1).stores({
      persons: 'id, name, relationCategory, kinship, familyGroupId, archived, createdAt, lastContactAt, *tags',
      families: 'id, name, createdAt',
      records: 'id, personId, direction, eventType, date, amountCents, batchId, createdAt, [personId+date]',
      eventTypes: 'id, name, builtin, order',
      reminders: 'id, personId, type, month, day',
      settings: 'key',
      batches: 'id, createdAt',
    })
  }
}

export const db = new ShuizhangDB()

let seeded = false

/** 首次启动时写入预置事件类型、家庭分组与设置 */
export async function ensureSeed() {
  if (seeded) return
  seeded = true
  const etCount = await db.eventTypes.count()
  if (etCount === 0) {
    await db.eventTypes.bulkAdd(
      DEFAULT_EVENT_TYPES.map((name, i) => ({
        id: uid(),
        name,
        builtin: true,
        order: i,
      })),
    )
  }
  const famCount = await db.families.count()
  if (famCount === 0) {
    await db.families.bulkAdd(
      DEFAULT_FAMILIES.map((name) => ({ id: uid(), name, createdAt: Date.now() })),
    )
  }
  const s = await db.settings.get('app')
  if (!s) {
    await db.settings.put({
      key: 'app',
      value: { notifications: false, installedAt: Date.now(), schema: 1 },
    })
  }
}

/** 重新计算某人最后往来时间 */
export async function refreshPersonLastContact(personId: string) {
  const recs = await db.records.where('personId').equals(personId).toArray()
  const latest = recs.reduce<number>((acc, r) => {
    const t = new Date(r.date + 'T00:00:00').getTime()
    return Number.isFinite(t) && t > acc ? t : acc
  }, 0)
  await db.persons.update(personId, { lastContactAt: latest || null })
}
