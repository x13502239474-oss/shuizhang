import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, History, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import { undoBatch } from '../lib/dataOps'
import { formatAmount } from '../lib/money'
import { useUI } from '../state/ui'
import { Confirm, Empty, PageHeader } from '../components/ui'
import { RecordRow } from '../components/RecordRow'

const SOURCE_LABEL: Record<string, string> = {
  image: '拍照识别',
  excel: 'Excel 导入',
  csv: 'CSV 导入',
  manual: '手动录入',
}

export function ImportHistoryPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const [openId, setOpenId] = useState<string | null>(null)
  const [toUndo, setToUndo] = useState<string | null>(null)

  const batches = useLiveQuery(() => db.batches.orderBy('createdAt').reverse().toArray(), [], [])
  const records = useLiveQuery(() => db.records.toArray(), [], [])

  return (
    <div>
      <PageHeader
        title="导入历史"
        subtitle="每次导入独立成批，可整批撤销"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />

      <div className="px-4 pt-4">
        {batches.length === 0 ? (
          <Empty
            icon={<History size={26} />}
            title="还没有导入记录"
            desc="从「历史账本导入」开始，把旧账本迁移进来。"
            action={
              <button className="btn-primary" onClick={() => navigate('/import')}>
                去导入
              </button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {batches.map((b) => {
              const recs = records.filter((r) => r.batchId === b.id)
              const open = openId === b.id
              return (
                <div key={b.id} className="overflow-hidden rounded-lg border border-line bg-paper-card">
                  <button className="w-full px-4 py-3 text-left" onClick={() => setOpenId(open ? null : b.id)}>
                    <div className="flex items-center justify-between">
                      <span className="text-[13.5px] text-ink">
                        {SOURCE_LABEL[b.source] ?? b.source}
                        {b.label ? <span className="ml-1.5 text-[11px] text-ink-mute">{b.label}</span> : null}
                      </span>
                      <span className="num text-[11px] text-ink-mute">
                        {new Date(b.createdAt).toLocaleDateString('zh-CN')}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-mute">
                      <span>记录 {recs.length} 条</span>
                      <span>新建人物 {b.stats.newPersons}</span>
                      <span className="text-moss-deep">送 ¥{formatAmount(b.stats.outCents)}</span>
                      <span className="text-navy-deep">收 ¥{formatAmount(b.stats.inCents)}</span>
                    </div>
                  </button>

                  {open && (
                    <div className="border-t border-line">
                      <div className="divide-y divide-line/70">
                        {recs.length === 0 && (
                          <div className="px-4 py-4 text-center text-[11.5px] text-ink-mute">
                            该批次的记录已被删除或撤销
                          </div>
                        )}
                        {recs.map((r) => (
                          <RecordRow key={r.id} record={r} />
                        ))}
                      </div>
                      {recs.length > 0 && (
                        <button
                          className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2.5 text-[12px] text-clay"
                          onClick={() => setToUndo(b.id)}
                        >
                          <RotateCcw size={13} /> 撤销这一批导入
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <p className="mt-4 px-1 text-[10.5px] leading-relaxed text-ink-faint">
          撤销只会删除该批次新增的记录；由该批次新建、且已无其他记录的人物档案也会一并删除。之前已有的数据不受影响。
        </p>
      </div>

      <Confirm
        open={!!toUndo}
        title="撤销这一批导入？"
        desc="该批次新增的往来记录会被删除，仅属于该批次的人物档案也会被清理。"
        danger
        confirmText="撤销"
        onCancel={() => setToUndo(null)}
        onConfirm={async () => {
          if (!toUndo) return
          try {
            const res = await undoBatch(toUndo)
            toast(`已撤销：删除 ${res.removedRecords} 条记录、${res.removedPersons} 位人物`)
          } catch {
            toast('撤销失败')
          }
          setToUndo(null)
        }}
      />
    </div>
  )
}
