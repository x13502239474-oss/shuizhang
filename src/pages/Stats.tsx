import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { db } from '../db/db'
import { byEventType, byPerson, filterByYear, totalsOf, yearlyTrend, yearsOf } from '../lib/stats'
import { formatAmount } from '../lib/money'
import { cx } from '../lib/utils'
import { Avatar, Empty, PageHeader } from '../components/ui'

const MOSS = '#3E5C4B'
const NAVY = '#33465B'
const GRID = '#E4DFD2'
const AXIS = '#86837A'

type RankKey = 'out' | 'in' | 'count' | 'recent'

export function StatsPage() {
  const navigate = useNavigate()
  const [year, setYear] = useState<number | 'all'>(new Date().getFullYear())
  const [rank, setRank] = useState<RankKey>('out')

  const records = useLiveQuery(() => db.records.toArray(), [], [])
  const years = useMemo(() => yearsOf(records), [records])
  const scoped = useMemo(() => filterByYear(records, year), [records, year])
  const t = useMemo(() => totalsOf(scoped), [scoped])
  const events = useMemo(() => byEventType(scoped), [scoped])
  const persons = useMemo(() => byPerson(scoped), [scoped])
  const trend = useMemo(() => yearlyTrend(records), [records])

  const ranked = useMemo(() => {
    const arr = [...persons]
    if (rank === 'out') return arr.sort((a, b) => b.outCents - a.outCents).filter((p) => p.outCents > 0)
    if (rank === 'in') return arr.sort((a, b) => b.inCents - a.inCents).filter((p) => p.inCents > 0)
    if (rank === 'count') return arr.sort((a, b) => b.count - a.count)
    return arr.sort((a, b) => b.lastDate.localeCompare(a.lastDate)).filter((p) => p.lastDate)
  }, [persons, rank])

  const eventChart = events.slice(0, 8).map((e) => ({
    name: e.name,
    送出: Math.round(e.outCents / 100),
    收到: Math.round(e.inCents / 100),
  }))

  const hasData = records.length > 0

  return (
    <div>
      <PageHeader
        title="统计分析"
        subtitle="围绕人情往来，而非消费账单"
        left={
          <button onClick={() => navigate(-1)} className="-ml-1 rounded-full p-1.5 text-ink-soft" aria-label="返回">
            <ArrowLeft size={19} />
          </button>
        }
      />

      <div className="px-4 pt-3">
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          <button className={cx('chip', year === 'all' && 'chip-on')} onClick={() => setYear('all')}>
            全部
          </button>
          {years.map((y) => (
            <button key={y} className={cx('chip', year === y && 'chip-on')} onClick={() => setYear(y)}>
              {y} 年
            </button>
          ))}
          {years.length === 0 && <span className="text-[12px] text-ink-mute">暂无数据</span>}
        </div>
      </div>

      {!hasData ? (
        <Empty
          icon={<TrendingUp size={26} />}
          title="还没有可统计的数据"
          desc="先记录几笔人情往来，这里会自动生成年度统计与人物排行。"
          action={
            <Link to="/" className="btn-primary">
              回到首页
            </Link>
          }
        />
      ) : (
        <div className="space-y-4 px-4 pt-3">
          {/* 年度统计 */}
          <section className="rounded-lg border border-line bg-paper-card">
            <div className="border-b border-line px-4 py-2.5 text-[12px] font-medium tracking-[0.12em] text-ink-mute">
              {year === 'all' ? '全部年份' : `${year} 年度`}概况
            </div>
            <div className="grid grid-cols-3 divide-x divide-line">
              <div className="px-4 py-3">
                <div className="text-[10.5px] text-ink-mute">送出总额</div>
                <div className="num mt-1 font-serif text-[19px] font-semibold text-moss-deep">{formatAmount(t.outCents)}</div>
                <div className="text-[10px] text-ink-faint">{t.outCount} 次</div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[10.5px] text-ink-mute">收到总额</div>
                <div className="num mt-1 font-serif text-[19px] font-semibold text-navy-deep">{formatAmount(t.inCents)}</div>
                <div className="text-[10px] text-ink-faint">{t.inCount} 次</div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[10.5px] text-ink-mute">往来人数</div>
                <div className="num mt-1 font-serif text-[19px] font-semibold text-ink">{t.persons}</div>
                <div className="text-[10px] text-ink-faint">{t.count} 笔</div>
              </div>
            </div>
            <div className="border-t border-line px-4 py-2 text-[10.5px] text-ink-faint">
              净往来 {t.netCents >= 0 ? '' : '−'}¥{formatAmount(Math.abs(t.netCents))}（送出 − 收到）
            </div>
          </section>

          {/* 事件类型 */}
          <section className="rounded-lg border border-line bg-paper-card p-4">
            <div className="mb-2 text-[12px] font-medium tracking-[0.12em] text-ink-mute">事件类型分布</div>
            {eventChart.length === 0 ? (
              <div className="py-6 text-center text-[12px] text-ink-mute">该年份没有记录</div>
            ) : (
              <div style={{ height: Math.max(180, eventChart.length * 34) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={eventChart} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid horizontal={false} stroke={GRID} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={58}
                      tick={{ fontSize: 11, fill: '#46463F' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${GRID}`, background: '#FFFDF8' }}
                      formatter={(v: any) => [`¥${Number(v).toLocaleString('zh-CN')}`, '']}
                    />
                    <Bar dataKey="送出" fill={MOSS} radius={[0, 3, 3, 0]} barSize={11} />
                    <Bar dataKey="收到" fill={NAVY} radius={[0, 3, 3, 0]} barSize={11} opacity={0.65} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="mt-2 space-y-1.5">
              {events.slice(0, 5).map((e) => (
                <div key={e.name} className="flex items-center justify-between text-[12px]">
                  <span className="text-ink-soft">
                    {e.name} <span className="text-ink-faint">· {e.count} 次</span>
                  </span>
                  <span className="num text-ink-mute">
                    送 {formatAmount(e.outCents)} / 收 {formatAmount(e.inCents)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 时间趋势 */}
          {trend.length > 1 && (
            <section className="rounded-lg border border-line bg-paper-card p-4">
              <div className="mb-2 text-[12px] font-medium tracking-[0.12em] text-ink-mute">年份趋势</div>
              <div style={{ height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend.map((p) => ({ ...p, 送出: Math.round(p.outCents / 100), 收到: Math.round(p.inCents / 100) }))} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="year" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${GRID}`, background: '#FFFDF8' }}
                      formatter={(v: any) => `¥${Number(v).toLocaleString('zh-CN')}`}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" />
                    <Line type="monotone" dataKey="送出" stroke={MOSS} strokeWidth={2} dot={{ r: 2.5 }} />
                    <Line type="monotone" dataKey="收到" stroke={NAVY} strokeWidth={2} dot={{ r: 2.5 }} opacity={0.75} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* 人物排行 */}
          <section className="rounded-lg border border-line bg-paper-card">
            <div className="border-b border-line px-4 py-2.5 text-[12px] font-medium tracking-[0.12em] text-ink-mute">人物往来排行</div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2.5">
              {[
                { k: 'out', label: '送出最多' },
                { k: 'in', label: '收到最多' },
                { k: 'count', label: '往来最多' },
                { k: 'recent', label: '最近往来' },
              ].map((o) => (
                <button key={o.k} className={cx('chip', rank === o.k && 'chip-on')} onClick={() => setRank(o.k as RankKey)}>
                  {o.label}
                </button>
              ))}
            </div>
            <div className="divide-y divide-line/70">
              {ranked.slice(0, 10).map((p, i) => (
                <Link key={p.personId} to={`/people/${p.personId}`} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="num w-4 text-[12px] text-ink-faint">{i + 1}</span>
                  <Avatar name={p.name} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] text-ink">{p.name}</div>
                    <div className="text-[10.5px] text-ink-mute">
                      {p.count} 次{p.lastDate ? ` · 最近 ${p.lastDate}` : ''}
                    </div>
                  </div>
                  <span className={cx('num text-[13px] font-medium', rank === 'in' ? 'text-navy-deep' : 'text-moss-deep')}>
                    {rank === 'in'
                      ? `¥${formatAmount(p.inCents)}`
                      : rank === 'count'
                        ? `${p.count} 次`
                        : rank === 'recent'
                          ? p.lastDate
                          : `¥${formatAmount(p.outCents)}`}
                  </span>
                </Link>
              ))}
              {ranked.length === 0 && <div className="py-8 text-center text-[12px] text-ink-mute">暂无数据</div>}
            </div>
          </section>

          <p className="px-1 pb-4 text-[10.5px] leading-relaxed text-ink-faint">
            统计口径：金额按「记录时的实际金额」累计；未填写金额的记录计入次数，不计入金额。
          </p>
        </div>
      )}
      <div className="h-6" />
    </div>
  )
}
