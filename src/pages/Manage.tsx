import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import { useUI } from '../state/ui'
import { Confirm, PageHeader } from '../components/ui'
import { cx, uid } from '../lib/utils'

export function EventTypesPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const types = useLiveQuery(() => db.eventTypes.orderBy('order').toArray(), [], [])
  const records = useLiveQuery(() => db.records.toArray(), [], [])
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [toDelete, setToDelete] = useState<{ id: string; name: string; count: number } | null>(null)

  const countOf = (n: string) => records.filter((r) => r.eventType === n).length

  async function add() {
    const n = name.trim()
    if (!n) return
    if (types.some((t) => t.name === n)) {
      toast('已存在同名事件类型')
      return
    }
    await db.eventTypes.add({ id: uid(), name: n, builtin: false, order: types.length })
    setName('')
    toast('已添加')
  }

  async function rename(id: string, oldName: string) {
    const n = editName.trim()
    if (!n) return
    await db.eventTypes.update(id, { name: n })
    // 同步更新历史记录中的事件名
    if (n !== oldName) {
      const affected = records.filter((r) => r.eventType === oldName)
      for (const r of affected) await db.records.update(r.id, { eventType: n })
    }
    setEditing(null)
    toast('已修改')
  }

  return (
    <div>
      <PageHeader
        title="事件类型"
        subtitle={`${types.length} 种 · 可自定义`}
        left={
          <button onClick={() => navigate(-1)} className="-ml-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />
      <div className="px-4 pt-4">
        <div className="flex gap-2">
          <input
            className="input flex-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="新增事件类型，如：谢师宴"
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button className="btn-primary px-3" onClick={add}>
            <Plus size={16} />
          </button>
        </div>

        <div className="mt-4 divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
          {types.map((t) => (
            <div key={t.id} className="flex items-center gap-2 px-4 py-2">
              {editing === t.id ? (
                <>
                  <input className="input flex-1 py-1.5" autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <button className="p-1.5 text-moss" onClick={() => rename(t.id, t.name)}>
                    <Check size={17} />
                  </button>
                  <button className="p-1.5 text-ink-mute" onClick={() => setEditing(null)}>
                    <X size={17} />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-[14.5px] text-ink">{t.name}</span>
                  {t.builtin && <span className="rounded-sm bg-paper-sunk px-1.5 py-0.5 text-[9.5px] text-ink-mute">预置</span>}
                  <span className="num w-10 text-right text-[11px] text-ink-faint">{countOf(t.name)} 条</span>
                  <button
                    className="p-1.5 text-ink-mute"
                    aria-label="重命名"
                    onClick={() => {
                      setEditing(t.id)
                      setEditName(t.name)
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    className="p-1.5 text-ink-faint"
                    onClick={() => setToDelete({ id: t.id, name: t.name, count: countOf(t.name) })}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-mute">
          重命名会自动同步历史记录中的事件名称。删除事件类型不会删除任何往来记录，相关记录会保留原事件名。
        </p>
      </div>

      <Confirm
        open={!!toDelete}
        title={`删除「${toDelete?.name ?? ''}」？`}
        desc={
          toDelete?.count
            ? `有 ${toDelete.count} 条往来记录使用了该类型。删除后这些记录仍保留原事件名，不受影响。`
            : '该类型暂未被使用。'
        }
        danger
        confirmText="删除"
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await db.eventTypes.delete(toDelete.id)
          setToDelete(null)
          toast('已删除')
        }}
      />
    </div>
  )
}

export function FamiliesPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const families = useLiveQuery(() => db.families.orderBy('createdAt').toArray(), [], [])
  const persons = useLiveQuery(() => db.persons.toArray(), [], [])
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [toDelete, setToDelete] = useState<{ id: string; name: string; count: number } | null>(null)

  const countOf = (id: string) => persons.filter((p) => p.familyGroupId === id).length

  async function add() {
    const n = name.trim()
    if (!n) return
    if (families.some((f) => f.name === n)) {
      toast('已存在同名分组')
      return
    }
    await db.families.add({ id: uid(), name: n, createdAt: Date.now() })
    setName('')
    toast('已添加')
  }

  return (
    <div>
      <PageHeader
        title="家庭分组"
        subtitle="父亲家族 · 母亲娘家 · 朋友…"
        left={
          <button onClick={() => navigate(-1)} className="-ml-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />
      <div className="px-4 pt-4">
        <div className="flex gap-2">
          <input
            className="input flex-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="新增分组，如：母亲娘家"
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button className="btn-primary px-3" onClick={add}>
            <Plus size={16} />
          </button>
        </div>

        <div className="mt-4 divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
          {families.map((f) => (
            <div key={f.id} className="flex items-center gap-2 px-4 py-2">
              {editing === f.id ? (
                <>
                  <input className="input flex-1 py-1.5" autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <button
                    className="p-1.5 text-moss"
                    onClick={async () => {
                      if (editName.trim()) await db.families.update(f.id, { name: editName.trim() })
                      setEditing(null)
                    }}
                  >
                    <Check size={17} />
                  </button>
                  <button className="p-1.5 text-ink-mute" onClick={() => setEditing(null)}>
                    <X size={17} />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-[14.5px] text-ink">{f.name}</span>
                  <span className="num w-12 text-right text-[11px] text-ink-faint">{countOf(f.id)} 人</span>
                  <button
                    className="p-1.5 text-ink-mute"
                    aria-label="重命名"
                    onClick={() => {
                      setEditing(f.id)
                      setEditName(f.name)
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button className="p-1.5 text-ink-faint" onClick={() => setToDelete({ id: f.id, name: f.name, count: countOf(f.id) })}>
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          ))}
          {families.length === 0 && <div className="py-8 text-center text-[12px] text-ink-mute">还没有分组</div>}
        </div>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-mute">
          一个人可以属于一个主要家庭分组，同时用「关系标签」标注其他归属（如：母亲娘家、球友）。
        </p>
      </div>

      <Confirm
        open={!!toDelete}
        title={`删除分组「${toDelete?.name ?? ''}」？`}
        desc={
          toDelete?.count
            ? `该分组下有 ${toDelete.count} 位人物，删除后他们会变为「未分组」，人物与记录都不会被删除。`
            : '该分组暂无人物。'
        }
        danger
        confirmText="删除"
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return
          for (const p of persons.filter((x) => x.familyGroupId === toDelete.id)) {
            await db.persons.update(p.id, { familyGroupId: null })
          }
          await db.families.delete(toDelete.id)
          setToDelete(null)
          toast('已删除')
        }}
      />
    </div>
  )
}

export { cx }
