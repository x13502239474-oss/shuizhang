import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, Plus, Search, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import type { Person } from '../types'
import { RELATION_CATEGORIES } from '../types'
import { fromNow } from '../lib/date'
import { useUI } from '../state/ui'
import { Avatar, Empty, PageHeader } from '../components/ui'
import { cx } from '../lib/utils'

type SortKey = 'last' | 'count' | 'out' | 'in' | 'name'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'last', label: '最近往来' },
  { key: 'count', label: '往来次数' },
  { key: 'out', label: '送出金额' },
  { key: 'in', label: '收到金额' },
  { key: 'name', label: '姓名' },
]

export function PeoplePage() {
  const navigate = useNavigate()
  const { openPerson } = useUI()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<string>('')
  const [family, setFamily] = useState<string>('')
  const [sort, setSort] = useState<SortKey>('last')
  const [showArchived, setShowArchived] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)

  const persons = useLiveQuery(() => db.persons.toArray(), [], [] as Person[])
  const families = useLiveQuery(() => db.families.toArray(), [], [])
  const records = useLiveQuery(() => db.records.toArray(), [], [])

  const stats = useMemo(() => {
    const map = new Map<string, { out: number; inn: number; count: number; last: string }>()
    for (const r of records) {
      const s = map.get(r.personId) ?? { out: 0, inn: 0, count: 0, last: '' }
      if (r.direction === 'out') s.out += r.amountCents ?? 0
      else s.inn += r.amountCents ?? 0
      s.count += 1
      if ((r.date || '') > s.last) s.last = r.date
      map.set(r.personId, s)
    }
    return map
  }, [records])

  const famName = (id?: string | null) => families.find((f) => f.id === id)?.name ?? ''

  const list = useMemo(() => {
    const key = q.trim()
    let arr = persons.filter((p) => (showArchived ? true : !p.archived))
    if (key) {
      arr = arr.filter(
        (p) =>
          p.name.includes(key) ||
          (p.kinship || '').includes(key) ||
          (p.relationCategory || '').includes(key) ||
          (p.region || '').includes(key) ||
          (p.workplace || '').includes(key) ||
          (p.note || '').includes(key) ||
          (p.tags ?? []).some((t) => t.includes(key)),
      )
    }
    if (category) arr = arr.filter((p) => p.relationCategory === category)
    if (family) arr = arr.filter((p) => (family === '__none' ? !p.familyGroupId : p.familyGroupId === family))
    const sorted = [...arr].sort((a, b) => {
      const sa = stats.get(a.id)
      const sb = stats.get(b.id)
      switch (sort) {
        case 'count':
          return (sb?.count ?? 0) - (sa?.count ?? 0)
        case 'out':
          return (sb?.out ?? 0) - (sa?.out ?? 0)
        case 'in':
          return (sb?.inn ?? 0) - (sa?.inn ?? 0)
        case 'name':
          return a.name.localeCompare(b.name, 'zh-CN')
        default:
          return (sb?.last ?? '').localeCompare(sa?.last ?? '')
      }
    })
    return sorted
  }, [persons, q, category, family, sort, stats, showArchived])

  const archivedCount = persons.filter((p) => p.archived).length

  return (
    <div>
      <PageHeader
        title="人物"
        subtitle={`${persons.filter((p) => !p.archived).length} 位亲友${archivedCount ? ` · ${archivedCount} 位已归档` : ''}`}
        right={
          <button className="rounded-full bg-moss p-2 text-paper-card" onClick={() => openPerson()} aria-label="新增人物">
            <Plus size={18} />
          </button>
        }
      />

      <div className="sticky top-[57px] z-10 bg-paper/95 px-4 pb-2 pt-3 backdrop-blur-md">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            className="input bg-paper-card pl-9 pr-9"
            placeholder="搜索姓名、关系、地区、备注"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-faint" onClick={() => setQ('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
          <button className={cx('chip', !category && !family && 'chip-on')} onClick={() => { setCategory(''); setFamily('') }}>
            全部
          </button>
          {families.map((f) => (
            <button
              key={f.id}
              className={cx('chip', family === f.id && 'chip-on')}
              onClick={() => {
                setFamily(family === f.id ? '' : f.id)
                setCategory('')
              }}
            >
              {f.name}
            </button>
          ))}
          {RELATION_CATEGORIES.map((c) => (
            <button
              key={c}
              className={cx('chip', category === c && 'chip-on')}
              onClick={() => {
                setCategory(category === c ? '' : c)
                setFamily('')
              }}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between">
          <div className="text-[11.5px] text-ink-mute">
            共 {list.length} 人
            {archivedCount > 0 && (
              <button className="ml-2 text-moss" onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? '隐藏归档' : '显示归档'}
              </button>
            )}
          </div>
          <div className="relative">
            <button
              className="flex items-center gap-1 rounded-full border border-line bg-paper-card px-2.5 py-1 text-[11.5px] text-ink-soft"
              onClick={() => setSortOpen((v) => !v)}
            >
              {SORTS.find((s) => s.key === sort)?.label}
              <ChevronDown size={12} />
            </button>
            {sortOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setSortOpen(false)} />
                <div className="absolute right-0 top-8 z-20 w-32 overflow-hidden rounded-md border border-line bg-paper-card shadow-lift">
                  {SORTS.map((s) => (
                    <button
                      key={s.key}
                      className={cx(
                        'block w-full px-3 py-2 text-left text-[12.5px]',
                        sort === s.key ? 'bg-moss-pale text-moss-deep' : 'text-ink-soft',
                      )}
                      onClick={() => {
                        setSort(s.key)
                        setSortOpen(false)
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pt-1">
        {list.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-paper-card/50">
            <Empty
              icon={<Users size={26} />}
              title={persons.length ? '没有符合条件的人物' : '还没有人物档案'}
              desc={persons.length ? '试试清空筛选条件或换个关键词。' : '人物是水账的核心。先建立一个亲友档案吧。'}
              action={
                !persons.length ? (
                  <button className="btn-primary" onClick={() => openPerson()}>
                    新增人物
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
            {list.map((p) => {
              const s = stats.get(p.id)
              return (
                <button
                  key={p.id}
                  onClick={() => navigate(`/people/${p.id}`)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-paper-deep/50"
                >
                  <Avatar name={p.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-[15px] font-medium text-ink">{p.name}</span>
                      {p.archived && <span className="rounded-sm bg-paper-sunk px-1 text-[9.5px] text-ink-mute">已归档</span>}
                      {(p.kinship || p.relationCategory) && (
                        <span className="shrink-0 text-[11px] text-ink-mute">
                          {[p.kinship, p.relationCategory === '待分类' ? '' : p.relationCategory].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-ink-mute">
                      {famName(p.familyGroupId) && <span className="mr-1.5">{famName(p.familyGroupId)}</span>}
                      {s ? `往来 ${s.count} 次 · ${s.last ? fromNow(s.last) : ''}` : '暂无往来'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {s ? (
                      <>
                        <div className="num text-[13px] font-medium text-moss-deep">送 {Math.round(s.out / 100).toLocaleString('zh-CN')}</div>
                        <div className="num text-[11px] text-navy-deep">收 {Math.round(s.inn / 100).toLocaleString('zh-CN')}</div>
                      </>
                    ) : (
                      <span className="text-[11px] text-ink-faint">—</span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="h-6" />
    </div>
  )
}
