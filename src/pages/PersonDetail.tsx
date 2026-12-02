import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft, Bell, Briefcase, MapPin, Pencil, Phone, Plus, Tag,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../db/db'
import { fmtDate, fromNow } from '../lib/date'
import { formatAmount } from '../lib/money'
import { personStats } from '../lib/stats'
import { useUI } from '../state/ui'
import { Avatar, Empty, MoneyText } from '../components/ui'
import { RecordRow } from '../components/RecordRow'
import { cx } from '../lib/utils'

export function PersonDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { openRecord, openPerson } = useUI()
  const [tab, setTab] = useState<'timeline' | 'analysis'>('timeline')

  const person = useLiveQuery(() => db.persons.get(id), [id])
  const records = useLiveQuery(() => db.records.where('personId').equals(id).toArray(), [id], [])
  const families = useLiveQuery(() => db.families.toArray(), [], [])
  const reminders = useLiveQuery(() => db.reminders.where('personId').equals(id).toArray(), [id], [])

  const sorted = useMemo(
    () => [...records].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt),
    [records],
  )
  const stats = useMemo(() => personStats(records), [records])
  const famName = families.find((f) => f.id === person?.familyGroupId)?.name

  const maxEvent = Math.max(1, ...stats.byEvent.map((e) => e.outCents + e.inCents))

  if (!person) {
    return (
      <div className="pt-20">
        <Empty title="人物不存在" desc="可能已被删除。" action={<Link className="btn-ghost" to="/people">返回人物列表</Link>} />
      </div>
    )
  }

  return (
    <div>
      <header
        className="sticky top-0 z-20 flex items-center gap-2 border-b border-line/70 bg-paper/92 px-3 py-2.5 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.625rem)' }}
      >
        <button onClick={() => navigate(-1)} className="rounded-full p-1.5 text-ink-soft" aria-label="返回">
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium text-ink">{person.name}</div>
          <div className="truncate text-[11px] text-ink-mute">
            {[person.kinship, person.relationCategory, famName].filter(Boolean).join(' · ')}
          </div>
        </div>
        <button className="rounded-full p-1.5 text-ink-soft" onClick={() => openPerson(person)} aria-label="编辑">
          <Pencil size={17} />
        </button>
      </header>

      {/* 档案 */}
      <section className="px-4 pt-5">
        <div className="flex items-start gap-3.5">
          <Avatar name={person.name} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="display truncate text-[22px] font-semibold text-ink">{person.name}</h1>
              {person.archived && <span className="rounded-sm bg-paper-sunk px-1.5 py-0.5 text-[10px] text-ink-mute">已归档</span>}
            </div>
            <div className="mt-1 text-[12.5px] text-ink-mute">
              {[person.kinship, person.relationCategory].filter(Boolean).join(' · ') || '关系待补充'}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-mute">
              {famName && (
                <span className="flex items-center gap-1">
                  <Tag size={11} /> {famName}
                </span>
              )}
              {person.phone && (
                <a href={`tel:${person.phone}`} className="flex items-center gap-1 text-moss">
                  <Phone size={11} /> {person.phone}
                </a>
              )}
              {person.region && (
                <span className="flex items-center gap-1">
                  <MapPin size={11} /> {person.region}
                </span>
              )}
              {person.workplace && (
                <span className="flex items-center gap-1">
                  <Briefcase size={11} /> {person.workplace}
                </span>
              )}
            </div>
          </div>
        </div>

        {(person.tags?.length || person.note) && (
          <div className="mt-3 space-y-2">
            {person.tags && person.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {person.tags.map((t) => (
                  <span key={t} className="rounded-full bg-paper-deep px-2 py-0.5 text-[11px] text-ink-soft">
                    {t}
                  </span>
                ))}
              </div>
            )}
            {person.note && (
              <p className="rounded-md border border-line/70 bg-paper-card px-3 py-2 text-[12.5px] leading-relaxed text-ink-soft">
                {person.note}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 统计 */}
      <section className="mt-5 px-4">
        <div className="rounded-lg border border-line bg-paper-card">
          <div className="grid grid-cols-2 divide-x divide-line">
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-ink-mute">我送出</div>
              <div className="mt-1 flex items-baseline gap-1">
                <MoneyText cents={stats.outCents} size="lg" showSign={false} />
              </div>
              <div className="mt-0.5 text-[10.5px] text-ink-faint">{stats.outCount} 笔</div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-ink-mute">我收到</div>
              <div className="mt-1 flex items-baseline gap-1">
                <MoneyText cents={stats.inCents} size="lg" showSign={false} />
              </div>
              <div className="mt-0.5 text-[10.5px] text-ink-faint">{stats.inCount} 笔</div>
            </div>
          </div>
          <div className="border-t border-line" />
          <div className="grid grid-cols-3 divide-x divide-line">
            <div className="px-4 py-3">
              <div className="text-[10.5px] text-ink-mute">净往来</div>
              <div className="num mt-0.5 font-serif text-[16px] font-semibold text-ink">
                {stats.netCents >= 0 ? '' : '−'}¥{formatAmount(Math.abs(stats.netCents))}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[10.5px] text-ink-mute">往来次数</div>
              <div className="num mt-0.5 font-serif text-[16px] font-semibold text-ink">{stats.count}</div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[10.5px] text-ink-mute">平均单次</div>
              <div className="num mt-0.5 font-serif text-[16px] font-semibold text-ink">
                {stats.avgCents ? `¥${formatAmount(stats.avgCents)}` : '—'}
              </div>
            </div>
          </div>
          <div className="border-t border-line px-4 py-2">
            <p className="text-[10.5px] leading-relaxed text-ink-faint">
              净往来 = 我送出 − 我收到，仅表示资金流向，<span className="text-ink-mute">不代表欠款或债务</span>。
              {stats.lastDate && ` 最近一次往来：${fmtDate(stats.lastDate)}（${fromNow(stats.lastDate)}）。`}
            </p>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <button className="btn-primary flex-1" onClick={() => openRecord({ personId: person.id })}>
            <Plus size={16} /> 给 {person.name} 记一笔
          </button>
          <Link to="/me/reminders" className="btn-ghost px-3.5" aria-label="提醒">
            <Bell size={17} />
            {reminders.length > 0 && <span className="num text-[11px]">{reminders.length}</span>}
          </Link>
        </div>
      </section>

      {/* Tab */}
      <div className="sticky top-[57px] z-10 mt-5 flex gap-5 border-b border-line bg-paper/95 px-4 backdrop-blur-md">
        {[
          { k: 'timeline', label: `往来时间线 ${stats.count}` },
          { k: 'analysis', label: '往来分析' },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k as any)}
            className={cx(
              'relative py-2.5 text-[13.5px] transition-colors',
              tab === t.k ? 'font-medium text-ink' : 'text-ink-mute',
            )}
          >
            {t.label}
            {tab === t.k && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-moss" />}
          </button>
        ))}
      </div>

      {tab === 'timeline' ? (
        <div className="px-4 pt-2">
          {sorted.length === 0 ? (
            <Empty title="还没有往来记录" desc="点击上方按钮，记下第一笔。" />
          ) : (
            <div className="space-y-2.5">
              {sorted.map((r) => (
                <div key={r.id} className="overflow-hidden rounded-lg border border-line bg-paper-card">
                  <div className="flex items-center justify-between border-b border-line/70 px-4 py-1.5 text-[10.5px] text-ink-mute">
                    <span>{fmtDate(r.date)}</span>
                    <span>{fromNow(r.date)}</span>
                  </div>
                  <RecordRow record={r} showPerson={false} showDate={false} onClick={() => openRecord({ record: r })} />
                  {r.note && <div className="px-4 pb-3 text-[11.5px] text-ink-mute">备注：{r.note}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 pt-3">
          {stats.count === 0 ? (
            <Empty title="暂无分析数据" desc="记录往来后，这里会显示事件类型分布与金额参考。" />
          ) : (
            <>
              <div className="rounded-lg border border-line bg-paper-card p-4">
                <div className="text-[12px] font-medium tracking-wide text-ink-soft">按事件类型</div>
                <div className="mt-3 space-y-2.5">
                  {stats.byEvent.map((e) => {
                    const total = e.outCents + e.inCents
                    return (
                      <div key={e.name}>
                        <div className="flex items-baseline justify-between text-[12px]">
                          <span className="text-ink-soft">
                            {e.name} <span className="text-ink-faint">· {e.count} 次</span>
                          </span>
                          <span className="num text-ink-mute">
                            {e.outCents > 0 && <span className="text-moss-deep">送 {formatAmount(e.outCents)}</span>}
                            {e.outCents > 0 && e.inCents > 0 && ' / '}
                            {e.inCents > 0 && <span className="text-navy-deep">收 {formatAmount(e.inCents)}</span>}
                          </span>
                        </div>
                        <div className="mt-1 flex h-[6px] overflow-hidden rounded-full bg-paper-sunk">
                          <div
                            className="h-full bg-moss/70"
                            style={{ width: `${(e.outCents / maxEvent) * 100}%` }}
                          />
                          <div
                            className="h-full bg-navy/60"
                            style={{ width: `${(e.inCents / maxEvent) * 100}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-line bg-paper-card p-4">
                <div className="text-[12px] font-medium tracking-wide text-ink-soft">最近三次往来</div>
                <div className="mt-2 divide-y divide-line/70">
                  {stats.recent.map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-2 text-[12.5px]">
                      <span className="text-ink-soft">
                        {fmtDate(r.date)} · {r.eventType}
                      </span>
                      <MoneyText cents={r.amountCents} direction={r.direction} size="sm" showSign={false} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-line bg-paper-deep/40 p-4 text-[12px] leading-relaxed text-ink-soft">
                <div className="mb-1 font-medium text-ink">下次随礼可参考</div>
                历史送出平均 <span className="num text-moss-deep">¥{formatAmount(stats.avgCents)}</span>
                ，共 {stats.outCount} 笔送出。
                {stats.byEvent[0] && (
                  <>
                    {' '}
                    最近最多的是「{stats.byEvent[0].name}」类往来。
                  </>
                )}
                <div className="mt-1 text-[11px] text-ink-faint">金额只是参考，人情不以数额衡量。</div>
              </div>
            </>
          )}
        </div>
      )}
      <div className="h-8" />
    </div>
  )
}
