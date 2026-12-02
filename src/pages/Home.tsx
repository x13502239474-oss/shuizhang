import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDownLeft, ArrowUpRight, Bell, ChevronRight, Search, Upload, UserPlus,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useMemo } from 'react'
import { db } from '../db/db'
import { fmtDate, todayISO, daysUntil } from '../lib/date'
import { formatAmount } from '../lib/money'
import { totalsOf } from '../lib/stats'
import { useUI } from '../state/ui'
import { Logo } from '../components/Logo'
import { RecordRow } from '../components/RecordRow'
import { Empty } from '../components/ui'

export function HomePage() {
  const navigate = useNavigate()
  const { openRecord, openPerson } = useUI()
  const year = new Date().getFullYear()

  const persons = useLiveQuery(() => db.persons.toArray(), [], [])
  const records = useLiveQuery(() => db.records.toArray(), [], [])
  const reminders = useLiveQuery(() => db.reminders.toArray(), [], [])

  const yearRecords = useMemo(
    () => records.filter((r) => (r.date || '').startsWith(String(year))),
    [records, year],
  )
  const t = useMemo(() => totalsOf(yearRecords), [yearRecords])

  const recent = useMemo(
    () => [...records].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt).slice(0, 8),
    [records],
  )

  const upcoming = useMemo(() => {
    const pmap = new Map(persons.map((p) => [p.id, p]))
    return reminders
      .map((r) => {
        const p = pmap.get(r.personId)
        if (!p) return null
        const days = daysUntil(r.month, r.day)
        return { r, p, days }
      })
      .filter((x): x is NonNullable<typeof x> => !!x && x.days <= 60)
      .sort((a, b) => a.days - b.days)
      .slice(0, 3)
  }, [reminders, persons])

  const empty = persons.length === 0

  return (
    <div>
      {/* 顶部 */}
      <header
        className="flex items-end justify-between px-4 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
      >
        <div className="flex items-center gap-2.5">
          <Logo size={38} />
          <div>
            <div className="display text-[19px] font-semibold leading-none tracking-wide text-ink">随账</div>
            <div className="mt-1 text-[10.5px] tracking-[0.22em] text-ink-mute">人情往来档案</div>
          </div>
        </div>
        <Link to="/search" className="rounded-full border border-line bg-paper-card p-2 text-ink-soft" aria-label="搜索">
          <Search size={17} />
        </Link>
      </header>

      <div className="px-4 pt-4">
        {/* 年度概览 */}
        <section className="rounded-lg border border-line bg-paper-card px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="text-[11px] tracking-[0.16em] text-ink-mute">{year} 年度</div>
            <Link to="/stats" className="flex items-center text-[11.5px] text-ink-mute">
              统计 <ChevronRight size={13} />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 divide-x divide-line">
            <div className="pr-3">
              <div className="text-[11px] text-ink-mute">送出</div>
              <div className="num mt-1 font-serif text-[24px] font-semibold leading-none text-moss-deep">
                {formatAmount(t.outCents)}
              </div>
              <div className="mt-1 text-[10px] text-ink-faint">{t.outCount} 笔</div>
            </div>
            <div className="px-3">
              <div className="text-[11px] text-ink-mute">收到</div>
              <div className="num mt-1 font-serif text-[24px] font-semibold leading-none text-navy-deep">
                {formatAmount(t.inCents)}
              </div>
              <div className="mt-1 text-[10px] text-ink-faint">{t.inCount} 笔</div>
            </div>
            <div className="pl-3">
              <div className="text-[11px] text-ink-mute">往来</div>
              <div className="num mt-1 font-serif text-[24px] font-semibold leading-none text-ink">{t.count}</div>
              <div className="mt-1 text-[10px] text-ink-faint">{t.persons} 人</div>
            </div>
          </div>
        </section>

        {/* 记一笔 */}
        <div className="mt-4 flex gap-2">
          <button className="btn-primary flex-1 py-3.5 text-[16px]" onClick={() => openRecord()}>
            记一笔
          </button>
          <button
            className="btn-ghost gap-1 px-3.5 py-3.5 text-[14px]"
            onClick={() => openRecord({ direction: 'in' })}
            aria-label="记录收礼"
          >
            <ArrowDownLeft size={17} /> 收礼
          </button>
        </div>

        {/* 快速操作 */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[
            { icon: UserPlus, label: '新增人物', onClick: () => openPerson() },
            { icon: ArrowUpRight, label: '记录送礼', onClick: () => openRecord({ direction: 'out' }) },
            { icon: Search, label: '搜索人物', onClick: () => navigate('/search') },
            { icon: Upload, label: '导入账本', onClick: () => navigate('/import') },
          ].map(({ icon: Icon, label, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              className="flex flex-col items-center gap-1.5 rounded-md border border-line bg-paper-card py-2.5 text-ink-soft active:bg-paper-deep/60"
            >
              <Icon size={17} strokeWidth={1.8} />
              <span className="text-[11px]">{label}</span>
            </button>
          ))}
        </div>

        {/* 近期提醒 */}
        {upcoming.length > 0 && (
          <section className="mt-5">
            <div className="section-title">
              <span className="flex items-center gap-1.5">
                <Bell size={13} /> 近期提醒
              </span>
              <Link to="/me/reminders" className="text-[11.5px] normal-case tracking-normal text-ink-mute">
                管理
              </Link>
            </div>
            <div className="divide-y divide-line/70 rounded-lg border border-line bg-paper-card">
              {upcoming.map(({ r, p, days }) => (
                <Link key={r.id} to={`/people/${p.id}`} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="w-[42px] text-center">
                    <div className="num text-[13px] font-medium text-ink-soft">{r.month}/{r.day}</div>
                    <div className="text-[10px] text-ink-faint">{days === 0 ? '今天' : `${days}天后`}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] text-ink">{p.name}</div>
                    <div className="truncate text-[11px] text-ink-mute">
                      {r.title || (r.type === 'birthday' ? '生日' : r.type === 'anniversary' ? '纪念日' : '重要日子')}
                      {r.year ? ` · ${r.year}年生` : ''}
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-ink-faint" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 最近往来 */}
        <section className="mt-5">
          <div className="section-title">
            <span>最近往来</span>
            <Link to="/records" className="text-[11.5px] normal-case tracking-normal text-ink-mute">
              全部
            </Link>
          </div>
          {recent.length > 0 ? (
            <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
              {recent.map((r) => (
                <RecordRow key={r.id} record={r} onClick={() => openRecord({ record: r })} />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong bg-paper-card/50">
              <Empty
                title={empty ? '还没有人物档案' : '还没有往来记录'}
                desc={
                  empty
                    ? '先建立第一个亲友档案，再记录你们之间的人情往来。'
                    : '点「记一笔」，记下第一次随礼或收礼。'
                }
                action={
                  <button className="btn-primary" onClick={() => (empty ? openPerson() : openRecord())}>
                    {empty ? '新增第一个人物' : '记一笔'}
                  </button>
                }
              />
            </div>
          )}
        </section>

        <p className="px-1 pb-6 pt-6 text-center text-[10.5px] leading-relaxed text-ink-faint">
          数据仅保存在本设备 · 不会上传到服务器
          <br />
          今天 {fmtDate(todayISO())}
        </p>
      </div>
    </div>
  )
}
