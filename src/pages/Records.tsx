import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookText, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import type { ContactRecord } from '../types'
import { fmtYearMonth } from '../lib/date'
import { formatAmount } from '../lib/money'
import { useUI } from '../state/ui'
import { Empty, PageHeader, Segmented } from '../components/ui'
import { RecordRow } from '../components/RecordRow'
import { cx } from '../lib/utils'

type DirFilter = 'all' | 'out' | 'in'

export function RecordsPage() {
  const { openRecord } = useUI()
  const [year, setYear] = useState<string>('all')
  const [dir, setDir] = useState<DirFilter>('all')
  const [eventType, setEventType] = useState('')
  const [q, setQ] = useState('')

  const records = useLiveQuery(() => db.records.toArray(), [], [] as ContactRecord[])
  const eventTypes = useLiveQuery(() => db.eventTypes.orderBy('order').toArray(), [], [])

  const years = useMemo(() => {
    const s = new Set<string>()
    for (const r of records) if (r.date) s.add(r.date.slice(0, 4))
    return Array.from(s).sort((a, b) => b.localeCompare(a))
  }, [records])

  const filtered = useMemo(() => {
    const key = q.trim()
    return records
      .filter((r) => (year === 'all' ? true : r.date.startsWith(year)))
      .filter((r) => (dir === 'all' ? true : r.direction === dir))
      .filter((r) => (eventType ? r.eventType === eventType : true))
      .filter((r) =>
        key
          ? r.personName.includes(key) ||
            (r.reason || '').includes(key) ||
            r.eventType.includes(key) ||
            (r.note || '').includes(key) ||
            (r.relationSnapshot || '').includes(key)
          : true,
      )
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt)
  }, [records, year, dir, eventType, q])

  const groups = useMemo(() => {
    const map = new Map<string, ContactRecord[]>()
    for (const r of filtered) {
      const k = (r.date || '').slice(0, 7)
      const arr = map.get(k) ?? []
      arr.push(r)
      map.set(k, arr)
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  const sumOut = filtered.filter((r) => r.direction === 'out').reduce((s, r) => s + (r.amountCents ?? 0), 0)
  const sumIn = filtered.filter((r) => r.direction === 'in').reduce((s, r) => s + (r.amountCents ?? 0), 0)

  return (
    <div>
      <PageHeader
        title="往来"
        subtitle={`${filtered.length} 条记录 · 送 ${formatAmount(sumOut)} / 收 ${formatAmount(sumIn)}`}
        right={
          <button className="rounded-full bg-moss p-2 text-paper-card" onClick={() => openRecord()} aria-label="记一笔">
            <Plus size={18} />
          </button>
        }
      />

      <div className="sticky top-[57px] z-10 bg-paper/95 px-4 pb-2 pt-3 backdrop-blur-md">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            className="input bg-paper-card pl-9 pr-9"
            placeholder="搜索姓名、事由、备注"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-faint" onClick={() => setQ('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="mt-2.5">
          <Segmented
            size="sm"
            value={dir}
            onChange={setDir}
            options={[
              { value: 'all', label: '全部' },
              { value: 'out', label: '我送出', tone: 'out' },
              { value: 'in', label: '我收到', tone: 'in' },
            ]}
          />
        </div>

        <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
          <button className={cx('chip', year === 'all' && 'chip-on')} onClick={() => setYear('all')}>
            全部年份
          </button>
          {years.map((y) => (
            <button key={y} className={cx('chip', year === y && 'chip-on')} onClick={() => setYear(y)}>
              {y} 年
            </button>
          ))}
        </div>

        <div className="no-scrollbar -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4">
          <button className={cx('chip', !eventType && 'chip-on')} onClick={() => setEventType('')}>
            全部事件
          </button>
          {eventTypes.map((e) => (
            <button key={e.id} className={cx('chip', eventType === e.name && 'chip-on')} onClick={() => setEventType(eventType === e.name ? '' : e.name)}>
              {e.name}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-1">
        {groups.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-paper-card/50">
            <Empty
              icon={<NotebookText size={26} />}
              title={records.length ? '没有符合条件的记录' : '还没有往来记录'}
              desc={records.length ? '换个筛选条件看看。' : '每一次随礼、收礼，都是关系的注脚。'}
              action={!records.length ? <button className="btn-primary" onClick={() => openRecord()}>记一笔</button> : undefined}
            />
          </div>
        ) : (
          groups.map(([month, list]) => {
            const mOut = list.filter((r) => r.direction === 'out').reduce((s, r) => s + (r.amountCents ?? 0), 0)
            const mIn = list.filter((r) => r.direction === 'in').reduce((s, r) => s + (r.amountCents ?? 0), 0)
            return (
              <div key={month} className="mb-4">
                <div className="section-title">
                  <span>{fmtYearMonth(month + '-01')}</span>
                  <span className="num normal-case tracking-normal text-ink-faint">
                    {mOut > 0 && `送 ${formatAmount(mOut)}`}
                    {mOut > 0 && mIn > 0 && ' · '}
                    {mIn > 0 && `收 ${formatAmount(mIn)}`}
                  </span>
                </div>
                <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
                  {list.map((r) => (
                    <RecordRow key={r.id} record={r} onClick={() => openRecord({ record: r })} />
                  ))}
                </div>
              </div>
            )
          })
        )}
      </div>
      <div className="h-6" />
    </div>
  )
}
