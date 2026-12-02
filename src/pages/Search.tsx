import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Search as SearchIcon, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import { fmtDate } from '../lib/date'
import { useUI } from '../state/ui'
import { Avatar, Empty, MoneyText, PageHeader } from '../components/ui'
import { cx } from '../lib/utils'

const SUGGESTIONS = ['表哥', '婚礼', '乔迁', '丧葬', '生日', '同事', '母亲娘家']

export function SearchPage() {
  const navigate = useNavigate()
  const { openRecord } = useUI()
  const [q, setQ] = useState('')

  const persons = useLiveQuery(() => db.persons.toArray(), [], [])
  const records = useLiveQuery(() => db.records.toArray(), [], [])
  const families = useLiveQuery(() => db.families.toArray(), [], [])

  const key = q.trim()
  const famName = (id?: string | null) => families.find((f) => f.id === id)?.name ?? ''

  const personHits = useMemo(() => {
    if (!key) return []
    return persons.filter(
      (p) =>
        p.name.includes(key) ||
        (p.kinship || '').includes(key) ||
        (p.relationCategory || '').includes(key) ||
        (p.region || '').includes(key) ||
        (p.workplace || '').includes(key) ||
        (p.note || '').includes(key) ||
        (p.phone || '').includes(key) ||
        famName(p.familyGroupId).includes(key) ||
        (p.tags ?? []).some((t) => t.includes(key)),
    )
  }, [persons, key, families])

  const recordHits = useMemo(() => {
    if (!key) return []
    const personIds = new Set(personHits.map((p) => p.id))
    return records
      .filter(
        (r) =>
          r.personName.includes(key) ||
          r.eventType.includes(key) ||
          (r.reason || '').includes(key) ||
          (r.note || '').includes(key) ||
          (r.relationSnapshot || '').includes(key) ||
          r.date.includes(key) ||
          personIds.has(r.personId),
      )
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 80)
  }, [records, key, personHits])

  const total = personHits.length + recordHits.length

  return (
    <div>
      <PageHeader
        title="搜索"
        subtitle="姓名 · 关系 · 事件 · 事由 · 日期 · 备注"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />

      <div className="sticky top-[57px] z-10 bg-paper/95 px-4 py-3 backdrop-blur-md">
        <div className="relative">
          <SearchIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            autoFocus
            className="input bg-paper-card pl-9 pr-9"
            placeholder="搜索「表哥」「婚礼」「张三」"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-faint" onClick={() => setQ('')}>
              <X size={14} />
            </button>
          )}
        </div>
        {!key && (
          <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
            {SUGGESTIONS.map((s) => (
              <button key={s} className="chip" onClick={() => setQ(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-4 pt-2">
        {!key ? (
          <Empty icon={<SearchIcon size={26} />} title="搜一搜" desc="可以搜姓名、亲属关系、事件类型、事由、年份，也可以直接搜「表哥」「婚礼」。" />
        ) : total === 0 ? (
          <Empty title={`没有找到「${key}」`} desc="换个关键词试试，或者直接新建人物 / 记一笔。" />
        ) : (
          <>
            {personHits.length > 0 && (
              <section className="mb-4">
                <div className="section-title">人物 · {personHits.length}</div>
                <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
                  {personHits.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => navigate(`/people/${p.id}`)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-paper-deep/50"
                    >
                      <Avatar name={p.name} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px] text-ink">{p.name}</div>
                        <div className="truncate text-[11px] text-ink-mute">
                          {[p.kinship, p.relationCategory, famName(p.familyGroupId)].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      {p.archived && <span className="text-[10px] text-ink-faint">已归档</span>}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {recordHits.length > 0 && (
              <section>
                <div className="section-title">往来记录 · {recordHits.length}</div>
                <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
                  {recordHits.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => openRecord({ record: r })}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-paper-deep/50"
                    >
                      <div className="w-[44px] shrink-0 text-[10px] leading-tight text-ink-mute">
                        <div className="num">{r.date.slice(0, 4)}</div>
                        <div className="num mt-0.5 text-[11px] text-ink-soft">
                          {r.date.slice(5, 7)}/{r.date.slice(8, 10)}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] text-ink">
                          {r.personName} <span className="text-[11px] text-ink-mute">{r.relationSnapshot}</span>
                        </div>
                        <div className="truncate text-[11px] text-ink-mute">
                          {r.eventType}
                          {r.reason ? ` · ${r.reason}` : ''}
                          {r.note ? ` · ${r.note}` : ''}
                        </div>
                      </div>
                      <MoneyText cents={r.amountCents} direction={r.direction} size="sm" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      <div className={cx('h-6')} />
    </div>
  )
}
