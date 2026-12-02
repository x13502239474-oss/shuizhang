import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Bell, BellOff, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import type { Person, ReminderType } from '../types'
import { daysInMonth, daysUntil } from '../lib/date'
import { notificationPermission, notificationSupported, requestNotificationPermission } from '../lib/notify'
import { useUI } from '../state/ui'
import { Avatar, Confirm, Empty, Field, PageHeader, Segmented, Sheet } from '../components/ui'
import { PersonPicker } from '../components/PersonPicker'
import { cx, uid } from '../lib/utils'

const TYPE_LABEL: Record<ReminderType, string> = { birthday: '生日', anniversary: '结婚纪念日', other: '其他重要日子' }

export function RemindersPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const [open, setOpen] = useState(false)
  const [person, setPerson] = useState<Person | null>(null)
  const [type, setType] = useState<ReminderType>('birthday')
  const [title, setTitle] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState(String(new Date().getMonth() + 1))
  const [day, setDay] = useState(String(new Date().getDate()))
  const [toDelete, setToDelete] = useState<string | null>(null)
  const [perm, setPerm] = useState(notificationPermission())

  const reminders = useLiveQuery(() => db.reminders.toArray(), [], [])
  const persons = useLiveQuery(() => db.persons.toArray(), [], [])

  const list = useMemo(() => {
    const pmap = new Map(persons.map((p) => [p.id, p]))
    return reminders
      .map((r) => ({ r, p: pmap.get(r.personId), days: daysUntil(r.month, r.day) }))
      .filter((x) => !!x.p)
      .sort((a, b) => a.days - b.days)
  }, [reminders, persons])

  async function save() {
    if (!person) {
      toast('请选择人物')
      return
    }
    const m = Number(month)
    const d = Math.min(Number(day), daysInMonth(m))
    if (!m || !d) {
      toast('请填写月份和日期')
      return
    }
    await db.reminders.add({
      id: uid(),
      personId: person.id,
      type,
      title: title.trim(),
      year: year ? Number(year) : null,
      month: m,
      day: d,
      createdAt: Date.now(),
    })
    setOpen(false)
    setPerson(null)
    setTitle('')
    setYear('')
    toast('提醒已添加')
  }

  return (
    <div>
      <PageHeader
        title="提醒"
        subtitle={`${list.length} 条提醒 · 手动设置，不自动推断`}
        left={
          <button onClick={() => navigate(-1)} className="-ml-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
        right={
          <button className="rounded-full bg-moss p-2 text-paper-card" onClick={() => setOpen(true)}>
            <Plus size={18} />
          </button>
        }
      />

      <div className="px-4 pt-4">
        {/* 通知权限 */}
        <div className="flex items-start gap-3 rounded-lg border border-line bg-paper-card px-4 py-3">
          {perm === 'granted' ? <Bell size={17} className="mt-0.5 text-moss" /> : <BellOff size={17} className="mt-0.5 text-ink-mute" />}
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-ink">本地通知</div>
            <div className="mt-0.5 text-[11px] leading-relaxed text-ink-mute">
              {!notificationSupported()
                ? '当前浏览器不支持通知，提醒仍会在首页展示。'
                : perm === 'granted'
                  ? '已授权。打开应用时会检查当天提醒并发送本地通知。'
                  : '未授权。只有在你点击授权后，才会在当天发送一次本地通知。'}
            </div>
          </div>
          {notificationSupported() && perm !== 'granted' && (
            <button
              className="btn-ghost shrink-0 px-2.5 py-1.5 text-[12px]"
              onClick={async () => {
                const ok = await requestNotificationPermission()
                setPerm(notificationPermission())
                toast(ok ? '已开启通知' : '未获得通知权限')
              }}
            >
              开启
            </button>
          )}
        </div>

        {list.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-paper-card/50">
            <Empty
              icon={<Bell size={26} />}
              title="还没有提醒"
              desc="为父亲、表哥或好友设置生日与纪念日，到日子会在首页提示。"
              action={
                <button className="btn-primary" onClick={() => setOpen(true)}>
                  添加提醒
                </button>
              }
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">
            {list.map(({ r, p, days }) => (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <div className="w-[46px] shrink-0 text-center">
                  <div className="num text-[14px] font-medium text-ink-soft">
                    {r.month}/{r.day}
                  </div>
                  <div className={cx('text-[10px]', days <= 7 ? 'text-clay' : 'text-ink-faint')}>
                    {days === 0 ? '今天' : `${days} 天后`}
                  </div>
                </div>
                <Avatar name={p!.name} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] text-ink">
                    {p!.name} <span className="text-[11px] text-ink-mute">{p!.kinship}</span>
                  </div>
                  <div className="truncate text-[11px] text-ink-mute">
                    {r.title || TYPE_LABEL[r.type]}
                    {r.year ? ` · ${r.year} 年生` : ''}
                  </div>
                </div>
                <button className="p-1.5 text-ink-faint" onClick={() => setToDelete(r.id)}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-mute">
          提醒日期由你手动设置，随账不会根据身份证或其他信息自动推算。公历日期，闰年 2 月 29 日自动按 2 月 28 日处理。
        </p>
      </div>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="添加提醒"
        footer={
          <button className="btn-primary w-full" onClick={save}>
            保存提醒
          </button>
        }
      >
        <Field label="人物">
          <PersonPicker value={person?.id} onChange={(p) => setPerson(p)} />
        </Field>
        <Field label="类型">
          <Segmented
            size="sm"
            value={type}
            onChange={setType}
            options={[
              { value: 'birthday', label: '生日' },
              { value: 'anniversary', label: '纪念日' },
              { value: 'other', label: '其他' },
            ]}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="月份">
            <input
              type="number"
              min={1}
              max={12}
              className="input num"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </Field>
          <Field label="日期">
            <input
              type="number"
              min={1}
              max={31}
              className="input num"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </Field>
        </div>
        <Field label="出生 / 起始年份（选填）">
          <input type="number" className="input num" value={year} onChange={(e) => setYear(e.target.value)} placeholder="如 1962" />
        </Field>
        <Field label="说明（选填）">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：六十大寿、结婚 30 周年" />
        </Field>
      </Sheet>

      <Confirm
        open={!!toDelete}
        title="删除这个提醒？"
        desc="只删除提醒，不影响人物档案与往来记录。"
        danger
        confirmText="删除"
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await db.reminders.delete(toDelete)
          setToDelete(null)
          toast('已删除')
        }}
      />
    </div>
  )
}
