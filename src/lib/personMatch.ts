import type { ContactRecord, DraftRecord, Person } from '../types'

function normName(s: string) {
  return (s || '').replace(/\s/g, '').trim()
}

/**
 * 人物匹配：只在姓名完全一致时给出候选，绝不自动合并同名的人。
 */
export function matchPersons(drafts: DraftRecord[], persons: Person[]): DraftRecord[] {
  const byName = new Map<string, Person[]>()
  for (const p of persons) {
    const k = normName(p.name)
    if (!k) continue
    const arr = byName.get(k) ?? []
    arr.push(p)
    byName.set(k, arr)
  }
  return drafts.map((d) => {
    const name = normName(d.name)
    if (!name) return { ...d, matchState: 'none' as const, matchPersonId: null, candidates: [] }
    const list = byName.get(name) ?? []
    if (list.length === 1) {
      const p = list[0]
      return {
        ...d,
        matchState: 'matched' as const,
        matchPersonId: p.id,
        candidates: [{ id: p.id, name: p.name, label: personLabel(p) }],
      }
    }
    if (list.length > 1) {
      return {
        ...d,
        matchState: 'ambiguous' as const,
        matchPersonId: null,
        candidates: list.map((p) => ({ id: p.id, name: p.name, label: personLabel(p) })),
      }
    }
    return { ...d, matchState: 'new' as const, matchPersonId: null, candidates: [] }
  })
}

export function personLabel(p: Person): string {
  const bits = [p.kinship, p.relationCategory].filter(Boolean)
  return bits.length ? bits.join(' · ') : '未分类'
}

/* ---------------- 重复检测 ---------------- */

function reasonSimilar(a?: string, b?: string): boolean {
  const x = (a || '').replace(/\s/g, '')
  const y = (b || '').replace(/\s/g, '')
  if (!x || !y) return false
  if (x === y) return true
  return x.includes(y) || y.includes(x)
}

export interface DupHit {
  existing: ContactRecord
  reason: string
  score: number
}

/**
 * 重复判断：人物 + 日期是前提，还必须叠加事件 / 事由 / 金额中的至少两项，
 * 避免「同一个人同一天相同金额」被误判为重复。
 */
export function scoreDuplicate(draft: DraftRecord, rec: ContactRecord): DupHit | null {
  if (!draft.matchPersonId || rec.personId !== draft.matchPersonId) return null
  if (!draft.date || rec.date !== draft.date) return null

  const amtMatch =
    draft.amountCents !== null &&
    draft.amountCents !== undefined &&
    rec.amountCents !== null &&
    rec.amountCents !== undefined &&
    draft.amountCents === rec.amountCents
  const evMatch = !!draft.eventType && draft.eventType === rec.eventType
  const rsMatch = reasonSimilar(draft.reason, rec.reason)
  const dirMatch = draft.direction === rec.direction

  let score = 4 // 同人同日
  if (amtMatch) score += 2
  if (evMatch) score += 2
  if (rsMatch) score += 2
  if (dirMatch) score += 1

  // 需要「金额 + 事件/事由」或「事件 + 事由」才判定重复
  const strong = (amtMatch && (evMatch || rsMatch)) || (evMatch && rsMatch)
  if (!strong || score < 8) return null

  const parts = ['同一人物', '同一天']
  if (amtMatch) parts.push('金额相同')
  if (evMatch) parts.push(`事件同为「${rec.eventType}」`)
  if (rsMatch) parts.push('事由相近')
  return { existing: rec, reason: parts.join('、'), score }
}

/** 对草稿批量查重（同时检查批内重复） */
export function detectDuplicates(drafts: DraftRecord[], existing: ContactRecord[]) {
  const byPerson = new Map<string, ContactRecord[]>()
  for (const r of existing) {
    const arr = byPerson.get(r.personId) ?? []
    arr.push(r)
    byPerson.set(r.personId, arr)
  }
  const out = drafts.map((d) => {
    if (!d.matchPersonId || d.skip) return d
    const pool = byPerson.get(d.matchPersonId) ?? []
    let best: DupHit | null = null
    for (const rec of pool) {
      const hit = scoreDuplicate(d, rec)
      if (hit && (!best || hit.score > best.score)) best = hit
    }
    if (!best) return { ...d, duplicateOf: null, duplicateReason: '' }
    return {
      ...d,
      duplicateOf: best.existing.id,
      duplicateReason: `${best.reason}（原记录：${best.existing.date} ${best.existing.eventType} ${
        best.existing.amountCents ? '¥' + (best.existing.amountCents / 100).toLocaleString('zh-CN') : '无金额'
      }）`,
    }
  })

  // 批内重复
  for (let i = 0; i < out.length; i++) {
    if (out[i].duplicateOf || out[i].skip) continue
    for (let j = 0; j < i; j++) {
      if (out[j].skip) continue
      if (!out[i].name || out[i].name !== out[j].name) continue
      if (!out[i].date || out[i].date !== out[j].date) continue
      const a = out[i]
      const b = out[j]
      const amt = a.amountCents !== null && a.amountCents === b.amountCents
      const ev = a.eventType && a.eventType === b.eventType
      const rs = reasonSimilar(a.reason, b.reason)
      if ((amt && (ev || rs)) || (ev && rs)) {
        out[i] = {
          ...a,
          duplicateOf: b.id,
          duplicateReason: '与本批次第 ' + (j + 1) + ' 条记录相似',
        }
        break
      }
    }
  }
  return out
}
