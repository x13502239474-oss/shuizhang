import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { ContactRecord } from '../types'
import { fromNow, parseISO, weekdayCN } from '../lib/date'
import { MoneyText } from './ui'
import { cx } from '../lib/utils'

/** 12/2 形式的短日期，避免「12月2日」在窄列里换行 */
function mdOf(iso: string): string {
  const d = parseISO(iso)
  if (!d) return '—'
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function RecordRow({
  record,
  onClick,
  showPerson = true,
  showDate = true,
}: {
  record: ContactRecord
  onClick?: () => void
  showPerson?: boolean
  showDate?: boolean
}) {
  const person = useLiveQuery(() => db.persons.get(record.personId), [record.personId])
  const relation = record.relationSnapshot || person?.kinship || person?.relationCategory || ''

  return (
    <button onClick={onClick} className={cx('flex w-full items-center gap-3 px-4 py-3 text-left', onClick && 'active:bg-paper-deep/50')}>
      {showDate && (
        <div className="w-[38px] shrink-0 text-center">
          <div className="num whitespace-nowrap text-[12.5px] font-medium leading-tight text-ink-soft">
            {mdOf(record.date)}
          </div>
          <div className="mt-0.5 text-[10px] text-ink-faint">{weekdayCN(record.date)}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          {showPerson && <span className="truncate text-[15px] font-medium text-ink">{record.personName}</span>}
          {showPerson && relation && <span className="shrink-0 text-[11px] text-ink-mute">{relation}</span>}
          {!showPerson && <span className="truncate text-[14.5px] text-ink">{record.eventType}</span>}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-mute">
          {showPerson && <span className="shrink-0">{record.eventType}</span>}
          {record.reason && (
            <>
              <span className="text-line-strong">·</span>
              <span className="truncate">{record.reason}</span>
            </>
          )}
          {!record.reason && record.giftText && (
            <>
              <span className="text-line-strong">·</span>
              <span className="truncate">{record.giftText}</span>
            </>
          )}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <MoneyText cents={record.amountCents} direction={record.direction} size="md" showSign={false} />
        <div className="mt-0.5 text-[10px] text-ink-faint">
          {record.direction === 'out' ? '送出' : '收到'}
          {fromNow(record.date) ? ` · ${fromNow(record.date)}` : ''}
        </div>
      </div>
    </button>
  )
}
