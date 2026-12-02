import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Copy, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { db } from '../db/db'
import type { ContactRecord, Direction, Person } from '../types'
import { centsToInput, formatAmount, yuanToCents } from '../lib/money'
import { fmtDate, todayISO } from '../lib/date'
import { deleteRecord, saveRecord } from '../lib/dataOps'
import { useUI } from '../state/ui'
import { Confirm, Field, MoneyText, Segmented, Sheet } from './ui'
import { PersonPicker } from './PersonPicker'
import { cx } from '../lib/utils'

const QUICK_AMOUNTS = [200, 300, 500, 600, 800, 1000, 1200, 2000]

export function RecordSheet() {
  const { recordSheet, closeRecord, toast } = useUI()
  const open = !!recordSheet
  const editing = recordSheet?.record ?? null

  const [personId, setPersonId] = useState<string | null>(null)
  const [direction, setDirection] = useState<Direction>('out')
  const [eventType, setEventType] = useState('婚礼')
  const [date, setDate] = useState(todayISO())
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [giftText, setGiftText] = useState('')
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  const eventTypes = useLiveQuery(() => db.eventTypes.orderBy('order').toArray(), [], [])

  useEffect(() => {
    if (!open) return
    if (editing) {
      setPersonId(editing.personId)
      setDirection(editing.direction)
      setEventType(editing.eventType)
      setDate(editing.date || todayISO())
      setReason(editing.reason || '')
      setAmount(centsToInput(editing.amountCents))
      setGiftText(editing.giftText || '')
      setNote(editing.note || '')
    } else {
      setPersonId(recordSheet?.personId ?? null)
      setDirection(recordSheet?.direction ?? 'out')
      setEventType('婚礼')
      setDate(todayISO())
      setReason('')
      setAmount('')
      setGiftText('')
      setNote('')
    }
  }, [open, editing, recordSheet?.personId, recordSheet?.direction])

  const person = useLiveQuery(
    async () => (personId ? ((await db.persons.get(personId)) ?? null) : null),
    [personId],
    null as Person | null,
  )

  const history = useLiveQuery(
    async () => {
      if (!personId) return []
      return db.records.where('personId').equals(personId).reverse().sortBy('date')
    },
    [personId],
    [] as ContactRecord[],
  )

  const lastWithAmount = useMemo(
    () => history.filter((r) => (r.amountCents ?? 0) > 0).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null,
    [history],
  )

  const amountCents = yuanToCents(amount)

  async function handleSave() {
    if (!personId) {
      toast('请先选择人物')
      return
    }
    if (!date) {
      toast('请填写日期')
      return
    }
    setSaving(true)
    try {
      const saved = await saveRecord({
        ...(editing ? { id: editing.id } : {}),
        personId,
        personName: person?.name,
        relationSnapshot: person?.kinship,
        direction,
        eventType,
        date,
        reason: reason.trim(),
        amountCents: amountCents,
        giftText: giftText.trim(),
        note: note.trim(),
      })
      toast(editing ? '已更新这条往来' : '已记下这笔往来')
      closeRecord()
      recordSheet?.onSaved?.(saved)
    } catch (e) {
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={closeRecord}
        title={editing ? '编辑往来' : '记一笔'}
        subtitle={editing ? '修改后立即生效' : '只填人物、事件、日期也能存'}
        full
        footer={
          <div className="flex gap-2">
            {editing && (
              <button className="btn-danger px-3" onClick={() => setConfirmDelete(true)} aria-label="删除">
                <Trash2 size={16} />
              </button>
            )}
            <button className="btn-primary flex-1" onClick={handleSave} disabled={saving || !personId}>
              {saving ? '保存中…' : editing ? '保存修改' : '保存'}
            </button>
          </div>
        }
      >
        <Field label="人物">
          <PersonPicker
            value={personId}
            onChange={(p) => {
              setPersonId(p.id)
              if (p.kinship) setEventType((v) => v)
            }}
          />
          {lastWithAmount && (
            <div className="mt-2 flex items-center gap-2 rounded-md bg-paper-deep/70 px-3 py-2 text-[12px] text-ink-soft">
              <Copy size={13} className="shrink-0 text-ink-mute" />
              <span className="min-w-0 flex-1 truncate">
                上次 {fmtDate(lastWithAmount.date)} · {lastWithAmount.eventType}
                {lastWithAmount.reason ? ` · ${lastWithAmount.reason}` : ''}
              </span>
              <MoneyText cents={lastWithAmount.amountCents} direction={lastWithAmount.direction} size="sm" showSign={false} />
            </div>
          )}
        </Field>

        <Field label="往来类型">
          <Segmented
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'out', label: '我送出', tone: 'out' },
              { value: 'in', label: '我收到', tone: 'in' },
            ]}
          />
        </Field>

        <Field label="事件类型">
          <div className="no-scrollbar -mx-1 flex flex-wrap gap-1.5">
            {eventTypes.map((e) => (
              <button
                key={e.id}
                className={cx('chip', eventType === e.name && 'chip-on')}
                onClick={() => setEventType(e.name)}
              >
                {e.name}
              </button>
            ))}
          </div>
        </Field>

        <Field label="日期">
          <div className="relative">
            <CalendarDays size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input type="date" lang="zh-CN" className="input pl-9" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </Field>

        <Field label="事由" hint="如：张三儿子结婚、表哥六十大寿。可留空。">
          <input
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="当时发生了什么事"
          />
        </Field>

        <Field label="金额（元，可留空）">
          <input
            type="number"
            inputMode="decimal"
            className="input num text-[18px]"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((a) => (
              <button key={a} className="chip num" onClick={() => setAmount(String(a))}>
                {a}
              </button>
            ))}
          </div>
        </Field>

        <Field label="礼物（选填）">
          <input
            className="input"
            value={giftText}
            onChange={(e) => setGiftText(e.target.value)}
            placeholder="如：两瓶酒、一箱水果"
          />
        </Field>

        <Field label="备注（选填）">
          <textarea
            className="input min-h-[72px]"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充说明，例如：由母亲代送"
          />
        </Field>

        {amountCents !== null && amountCents > 0 && (
          <div className="mb-2 rounded-md border border-line bg-paper-deep/50 px-3 py-2.5 text-[12.5px] text-ink-soft">
            将记录为 <MoneyText cents={amountCents} direction={direction} showSign={false} />{' '}
            {direction === 'out' ? '送出' : '收到'}，¥{formatAmount(amountCents)}
          </div>
        )}
      </Sheet>

      <Confirm
        open={confirmDelete}
        title="删除这条往来？"
        desc="删除后无法恢复。建议先备份数据。"
        danger
        confirmText="删除"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (editing) await deleteRecord(editing.id)
          setConfirmDelete(false)
          closeRecord()
          toast('已删除')
        }}
      />
    </>
  )
}
