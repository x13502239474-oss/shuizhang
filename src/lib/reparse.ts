import type { DraftRecord, DraftField, FieldConflict } from '../types'

export const EDITABLE_FIELDS: { key: DraftField; label: string }[] = [
  { key: 'name', label: '姓名' },
  { key: 'relation', label: '关系' },
  { key: 'date', label: '日期' },
  { key: 'eventType', label: '事件' },
  { key: 'reason', label: '事由' },
  { key: 'amountCents', label: '金额' },
  { key: 'direction', label: '送/收' },
  { key: 'note', label: '备注' },
]

function asStr(v: unknown): string {
  if (v === null || v === undefined) return ''
  return String(v)
}

function keyOf(r: DraftRecord): string {
  return [r.name, r.date, r.amountCents ?? '', r.direction].join('|')
}

/**
 * 把「新解析结果」与「上一轮结果」合并：
 * 1. 优先按原文行匹配；其次按 姓名+日期+金额+方向 匹配；最后按位置匹配
 * 2. 人工修改过的字段一律保留
 * 3. 若同一字段的自动解析值发生变化，生成冲突提示，由用户决定是否采用新值
 * 4. 未能在新原文中匹配到的旧记录不丢弃，标记为「保留」
 */
export function mergeReparsed(prev: DraftRecord[], next: DraftRecord[]): DraftRecord[] {
  const used = new Set<string>()
  const byRaw = new Map<string, DraftRecord[]>()
  const byKey = new Map<string, DraftRecord[]>()
  for (const p of prev) {
    const arr = byRaw.get(p.raw) ?? []
    arr.push(p)
    byRaw.set(p.raw, arr)
    const k = keyOf(p)
    const arr2 = byKey.get(k) ?? []
    arr2.push(p)
    byKey.set(k, arr2)
  }

  const result: DraftRecord[] = []

  next.forEach((n, i) => {
    let match = (byRaw.get(n.raw) ?? []).find((p) => !used.has(p.id))
    if (!match) match = (byKey.get(keyOf(n)) ?? []).find((p) => !used.has(p.id))
    if (!match) {
      const candidate = prev[i]
      if (candidate && !used.has(candidate.id) && candidate.sourceImage === n.sourceImage) {
        const a = candidate.raw.slice(0, 4)
        const b = n.raw.slice(0, 4)
        if (a && b && (a === b || candidate.name === n.name)) match = candidate
      }
    }
    if (!match) {
      result.push({ ...n, conflicts: [] })
      return
    }
    used.add(match.id)
    result.push(applyManual(match, n))
  })

  // 未被匹配但有人工痕迹的记录：保留，避免丢失用户确认过的内容
  for (const p of prev) {
    if (used.has(p.id)) continue
    const touched = Object.keys(p.manual).length > 0 || p.matchPersonId
    if (!touched) continue
    result.push({
      ...p,
      issues: Array.from(new Set([...p.issues, '最新原文中未找到这一行，已保留，请确认是否删除'])),
    })
  }

  return result
}

function applyManual(prev: DraftRecord, next: DraftRecord): DraftRecord {
  const merged: DraftRecord = {
    ...next,
    id: prev.id,
    sourceImage: next.sourceImage ?? prev.sourceImage,
    manual: { ...prev.manual },
    auto: { ...next.auto },
    skip: prev.skip,
    matchPersonId: prev.matchPersonId ?? null,
    matchState: prev.matchState,
    candidates: prev.candidates,
    conflicts: [],
  }
  const conflicts: FieldConflict[] = []
  for (const { key, label } of EDITABLE_FIELDS) {
    if (!prev.manual[key]) continue
    const manualVal = (prev as any)[key]
    const newAuto = (next as any)[key]
    const oldAuto = (prev.auto as any)?.[key]
    ;(merged as any)[key] = manualVal
    if (asStr(newAuto) !== asStr(oldAuto) && asStr(newAuto) !== asStr(manualVal)) {
      conflicts.push({
        field: key,
        manualValue: label === '金额' ? formatCents(manualVal) : asStr(manualVal),
        autoValue: label === '金额' ? formatCents(newAuto) : asStr(newAuto),
      })
    }
  }
  merged.conflicts = conflicts
  return merged
}

function formatCents(v: unknown) {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  return `¥${(n / 100).toLocaleString('zh-CN')}`
}

/** 采纳冲突中的「新解析值」 */
export function acceptConflict(r: DraftRecord, field: DraftField): DraftRecord {
  const nextAuto = (r.auto as any)?.[field]
  return {
    ...r,
    [field]: nextAuto,
    manual: { ...r.manual, [field]: false },
    conflicts: (r.conflicts ?? []).filter((c) => c.field !== field),
  } as DraftRecord
}

/** 保留冲突中的「人工值」 */
export function keepConflict(r: DraftRecord, field: DraftField): DraftRecord {
  return { ...r, conflicts: (r.conflicts ?? []).filter((c) => c.field !== field) }
}
