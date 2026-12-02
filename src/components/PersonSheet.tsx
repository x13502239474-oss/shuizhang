import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { db } from '../db/db'
import type { Family, Person } from '../types'
import { KINSHIP_OPTIONS, RELATION_CATEGORIES } from '../types'
import { deletePersonSafe, savePerson } from '../lib/dataOps'
import { useUI } from '../state/ui'
import { Confirm, Field, Segmented, Sheet } from './ui'
import { cx, uid } from '../lib/utils'

export function PersonSheet() {
  const { personSheet, closePerson, toast } = useUI()
  const open = !!personSheet
  const editing = personSheet?.person ?? null

  const [name, setName] = useState('')
  const [gender, setGender] = useState<'male' | 'female' | ''>('')
  const [phone, setPhone] = useState('')
  const [kinship, setKinship] = useState('')
  const [category, setCategory] = useState('待分类')
  const [familyGroupId, setFamilyGroupId] = useState<string>('')
  const [region, setRegion] = useState('')
  const [workplace, setWorkplace] = useState('')
  const [tags, setTags] = useState('')
  const [note, setNote] = useState('')
  const [newFamily, setNewFamily] = useState('')
  const [addingFamily, setAddingFamily] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const families = useLiveQuery(() => db.families.orderBy('createdAt').toArray(), [], [] as Family[])
  const recordCount = useLiveQuery(
    async () => (editing ? db.records.where('personId').equals(editing.id).count() : 0),
    [editing?.id],
    0,
  )

  useEffect(() => {
    if (!open) return
    if (editing) {
      setName(editing.name)
      setGender(editing.gender ?? '')
      setPhone(editing.phone ?? '')
      setKinship(editing.kinship ?? '')
      setCategory(editing.relationCategory ?? '待分类')
      setFamilyGroupId(editing.familyGroupId ?? '')
      setRegion(editing.region ?? '')
      setWorkplace(editing.workplace ?? '')
      setTags((editing.tags ?? []).join(' '))
      setNote(editing.note ?? '')
    } else {
      setName('')
      setGender('')
      setPhone('')
      setKinship('')
      setCategory('待分类')
      setFamilyGroupId('')
      setRegion('')
      setWorkplace('')
      setTags('')
      setNote('')
    }
  }, [open, editing])

  async function addFamily() {
    const n = newFamily.trim()
    if (!n) return
    const f: Family = { id: uid(), name: n, createdAt: Date.now() }
    await db.families.add(f)
    setFamilyGroupId(f.id)
    setNewFamily('')
    setAddingFamily(false)
  }

  async function save() {
    if (!name.trim()) {
      toast('请填写姓名')
      return
    }
    await savePerson({
      ...(editing ? { id: editing.id } : {}),
      name: name.trim(),
      gender,
      phone: phone.trim(),
      kinship: kinship.trim(),
      relationCategory: category,
      familyGroupId: familyGroupId || null,
      region: region.trim(),
      workplace: workplace.trim(),
      tags: tags.split(/[\s,，]+/).filter(Boolean),
      note: note.trim(),
    })
    toast(editing ? '已保存' : '人物已建立')
    closePerson()
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={closePerson}
        title={editing ? '编辑人物' : '新增人物'}
        subtitle={editing ? `${recordCount} 条往来记录` : '关系可手动设置，不做自动推断'}
        full
        footer={
          <div className="flex gap-2">
            {editing && (
              <button className="btn-danger px-3" onClick={() => setConfirmDelete(true)} aria-label="删除">
                <Trash2 size={16} />
              </button>
            )}
            <button className="btn-primary flex-1" onClick={save}>
              {editing ? '保存' : '建立档案'}
            </button>
          </div>
        }
      >
        <Field label="姓名">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="必填" />
        </Field>

        <Field label="性别">
          <Segmented
            size="sm"
            value={gender}
            onChange={(v) => setGender(v)}
            options={[
              { value: '', label: '不填' },
              { value: 'male', label: '男' },
              { value: 'female', label: '女' },
            ]}
          />
        </Field>

        <Field label="亲属关系" hint="可自由输入，如「三叔」「表姐夫」。系统不会自动推断。">
          <input className="input" value={kinship} onChange={(e) => setKinship(e.target.value)} placeholder="如：表哥" />
          <div className="no-scrollbar mt-2 flex flex-wrap gap-1.5">
            {KINSHIP_OPTIONS.map((k) => (
              <button key={k} className={cx('chip', kinship === k && 'chip-on')} onClick={() => setKinship(k)}>
                {k}
              </button>
            ))}
          </div>
        </Field>

        <Field label="关系类别">
          <div className="flex flex-wrap gap-1.5">
            {RELATION_CATEGORIES.map((c) => (
              <button key={c} className={cx('chip', category === c && 'chip-on')} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </Field>

        <Field label="家庭 / 家族分组">
          <select className="input" value={familyGroupId} onChange={(e) => setFamilyGroupId(e.target.value)}>
            <option value="">未分组</option>
            {families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {addingFamily ? (
            <div className="mt-2 flex gap-2">
              <input
                className="input flex-1"
                autoFocus
                value={newFamily}
                onChange={(e) => setNewFamily(e.target.value)}
                placeholder="新分组名称，如：母亲娘家"
                onKeyDown={(e) => e.key === 'Enter' && addFamily()}
              />
              <button className="btn-primary px-3" onClick={addFamily}>
                添加
              </button>
            </div>
          ) : (
            <button className="mt-2 text-[12.5px] text-moss" onClick={() => setAddingFamily(true)}>
              + 新建分组
            </button>
          )}
        </Field>

        <Field label="关系标签（选填）" hint="用空格分隔，如：母亲娘家 球友 佛山">
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="多个标签用空格分隔" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="手机号码">
            <input className="input num" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="所属地区">
            <input className="input" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="如：佛山南海" />
          </Field>
        </div>

        <Field label="工作单位">
          <input className="input" value={workplace} onChange={(e) => setWorkplace(e.target.value)} />
        </Field>

        <Field label="备注">
          <textarea className="input min-h-[80px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="任何想记住的信息" />
        </Field>

        {editing && (
          <div className="rounded-md border border-line bg-paper-deep/50 px-3 py-2.5 text-[12px] leading-relaxed text-ink-mute">
            <Archive size={13} className="mr-1 inline" />
            删除人物时若存在往来记录，将自动改为「归档」，历史记录仍可查询。
          </div>
        )}
      </Sheet>

      <Confirm
        open={confirmDelete}
        title={recordCount > 0 ? '归档该人物？' : '删除该人物？'}
        desc={
          recordCount > 0
            ? `该人物有 ${recordCount} 条往来记录，不会被物理删除，将归档保留以便查询。`
            : '该人物没有任何往来记录，将被彻底删除。'
        }
        danger
        confirmText={recordCount > 0 ? '归档' : '删除'}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (!editing) return
          const res = await deletePersonSafe(editing.id)
          setConfirmDelete(false)
          closePerson()
          toast(res.archived ? '已归档，历史记录仍可查询' : '已删除')
        }}
      />
    </>
  )
}
