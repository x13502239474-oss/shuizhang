import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Plus, Search, UserRound, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import type { Person } from '../types'
import { cx } from '../lib/utils'
import { Avatar, Sheet } from './ui'
import { savePerson } from '../lib/dataOps'
import { RELATION_CATEGORIES, KINSHIP_OPTIONS } from '../types'

export function PersonPicker({
  value,
  onChange,
  allowCreate = true,
}: {
  value?: string | null
  onChange: (p: Person) => void
  allowCreate?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newKinship, setNewKinship] = useState('')
  const [newCategory, setNewCategory] = useState('待分类')

  const persons = useLiveQuery(() => db.persons.orderBy('name').toArray(), [], [])
  const recentIds = useLiveQuery(async () => {
    const recs = await db.records.orderBy('createdAt').reverse().limit(40).toArray()
    const seen: string[] = []
    for (const r of recs) if (!seen.includes(r.personId)) seen.push(r.personId)
    return seen.slice(0, 6)
  }, [], [] as string[])

  const selected = useMemo(() => persons.find((p) => p.id === value) ?? null, [persons, value])
  const active = persons.filter((p) => !p.archived)
  const filtered = useMemo(() => {
    const key = q.trim()
    if (!key) return active
    return active.filter(
      (p) =>
        p.name.includes(key) ||
        (p.kinship || '').includes(key) ||
        (p.relationCategory || '').includes(key) ||
        (p.phone || '').includes(key),
    )
  }, [active, q])

  const recent = recentIds.map((id) => active.find((p) => p.id === id)).filter(Boolean) as Person[]

  async function create() {
    const name = newName.trim()
    if (!name) return
    const p = await savePerson({ name, kinship: newKinship, relationCategory: newCategory })
    setCreating(false)
    setNewName('')
    setNewKinship('')
    setNewCategory('待分类')
    setOpen(false)
    setQ('')
    onChange(p)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-md border border-line bg-paper-card px-3 py-2.5 text-left"
      >
        {selected ? (
          <>
            <Avatar name={selected.name} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] text-ink">{selected.name}</div>
              <div className="truncate text-[11.5px] text-ink-mute">
                {[selected.kinship, selected.relationCategory].filter(Boolean).join(' · ') || '未分类'}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-paper-deep text-ink-faint">
              <UserRound size={18} />
            </div>
            <div className="flex-1 text-[14px] text-ink-faint">选择人物</div>
          </>
        )}
        <span className="text-[12px] text-moss">更换</span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={creating ? '新建人物' : '选择人物'} full>
        {creating ? (
          <div>
            <label className="field-label">姓名</label>
            <input
              autoFocus
              className="input mb-4"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="如：张三"
            />
            <label className="field-label">亲属关系（选填，可自定义）</label>
            <input
              className="input mb-2"
              value={newKinship}
              onChange={(e) => setNewKinship(e.target.value)}
              placeholder="如：表哥"
            />
            <div className="mb-4 flex flex-wrap gap-1.5">
              {KINSHIP_OPTIONS.slice(0, 12).map((k) => (
                <button key={k} className="chip" onClick={() => setNewKinship(k)}>
                  {k}
                </button>
              ))}
            </div>
            <label className="field-label">关系类别</label>
            <div className="mb-6 flex flex-wrap gap-1.5">
              {RELATION_CATEGORIES.map((c) => (
                <button
                  key={c}
                  className={cx('chip', newCategory === c && 'chip-on')}
                  onClick={() => setNewCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" onClick={() => setCreating(false)}>
                返回
              </button>
              <button className="btn-primary flex-1" onClick={create} disabled={!newName.trim()}>
                创建并选择
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="relative mb-3">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                autoFocus
                className="input pl-9 pr-9"
                placeholder="搜索姓名、关系、手机号"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {q && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-faint"
                  onClick={() => setQ('')}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {!q && recent.length > 0 && (
              <>
                <div className="section-title">最近往来</div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {recent.map((p) => (
                    <button
                      key={p.id}
                      className="chip"
                      onClick={() => {
                        onChange(p)
                        setOpen(false)
                      }}
                    >
                      {p.name}
                      {p.kinship ? <span className="text-ink-faint">{p.kinship}</span> : null}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="section-title">全部人物 · {filtered.length}</div>
            <div className="divide-y divide-line/70">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onChange(p)
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-3 py-2.5 text-left"
                >
                  <Avatar name={p.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] text-ink">{p.name}</div>
                    <div className="truncate text-[11.5px] text-ink-mute">
                      {[p.kinship, p.relationCategory].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {value === p.id && <Check size={16} className="text-moss" />}
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="py-8 text-center text-[13px] text-ink-mute">
                  没有找到「{q}」
                  {allowCreate && (
                    <div className="mt-3">
                      <button
                        className="btn-primary"
                        onClick={() => {
                          setNewName(q.trim())
                          setCreating(true)
                        }}
                      >
                        <Plus size={16} /> 新建人物「{q.trim()}」
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {allowCreate && filtered.length > 0 && (
              <button
                className="btn-ghost mt-4 w-full"
                onClick={() => {
                  setNewName(q.trim())
                  setCreating(true)
                }}
              >
                <Plus size={16} /> 新建人物
              </button>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}
