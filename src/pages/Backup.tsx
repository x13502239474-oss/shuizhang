import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowLeft, Database, Download, FileJson, FileSpreadsheet, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import {
  buildBackup, clearAllData, downloadBackup, exportPersonsCsv, exportRecordsCsv,
  restoreBackup, type BackupFile, type RestoreMode,
} from '../lib/backup'
import { ensureSeed } from '../db/db'
import { useUI } from '../state/ui'
import { Confirm, PageHeader, Sheet } from '../components/ui'
import { formatAmount } from '../lib/money'

export function BackupPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ file: BackupFile; name: string } | null>(null)
  const [mode, setMode] = useState<RestoreMode>('merge')
  const [confirmClear, setConfirmClear] = useState(false)

  const counts = useLiveQuery(async () => {
    const [persons, records, families, eventTypes, reminders, batches] = await Promise.all([
      db.persons.count(), db.records.count(), db.families.count(),
      db.eventTypes.count(), db.reminders.count(), db.batches.count(),
    ])
    const last = await db.settings.get('lastBackupAt')
    return { persons, records, families, eventTypes, reminders, batches, lastBackupAt: (last?.value as number) ?? 0 }
  }, [], null)

  async function pickFile(f: File) {
    try {
      const text = await f.text()
      const json = JSON.parse(text) as BackupFile
      if (json.app !== 'shuizhang') throw new Error('格式不符')
      setPreview({ file: json, name: f.name })
    } catch {
      toast('无法读取该文件，请确认是随账导出的 JSON 备份')
    }
  }

  return (
    <div>
      <PageHeader
        title="备份与恢复"
        subtitle="JSON 完整备份 · CSV 导出"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />

      <div className="px-4 pt-4">
        <div className="rounded-lg border border-line bg-paper-card">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[12px] font-medium tracking-[0.12em] text-ink-mute">
            <Database size={13} /> 当前数据库
          </div>
          <div className="grid grid-cols-3 divide-x divide-line text-center">
            {[
              { k: '人物', v: counts?.persons ?? 0 },
              { k: '往来', v: counts?.records ?? 0 },
              { k: '分组', v: counts?.families ?? 0 },
            ].map((x) => (
              <div key={x.k} className="py-3">
                <div className="num font-serif text-[19px] font-semibold text-ink">{x.v}</div>
                <div className="text-[10.5px] text-ink-mute">{x.k}</div>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-4 py-2 text-[10.5px] text-ink-faint">
            {counts?.lastBackupAt
              ? `上次导出备份：${new Date(counts.lastBackupAt).toLocaleString('zh-CN')}`
              : '尚未导出过备份，建议现在就做一次。'}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <button
            className="btn-primary w-full py-3"
            onClick={async () => {
              const b = await downloadBackup()
              toast(`已导出 ${b.counts.persons} 位人物、${b.counts.records} 条往来`)
            }}
          >
            <FileJson size={17} /> 导出 JSON 完整备份
          </button>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => exportRecordsCsv()}>
              <FileSpreadsheet size={16} /> 导出往来 CSV
            </button>
            <button className="btn-ghost flex-1" onClick={() => exportPersonsCsv()}>
              <Download size={16} /> 导出人物 CSV
            </button>
          </div>
        </div>

        <div className="mt-6">
          <div className="section-title">恢复数据</div>
          <button className="btn-ghost w-full py-3" onClick={() => fileRef.current?.click()}>
            <Upload size={17} /> 选择 JSON 备份文件
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) pickFile(f)
              e.target.value = ''
            }}
          />
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-ink-mute">
            恢复前建议先导出一次当前数据。合并模式只会补充备份中「当前设备不存在」的记录，不会覆盖已有内容。
          </p>
        </div>

        <div className="mt-6">
          <div className="section-title">危险操作</div>
          <button className="btn-danger w-full py-3" onClick={() => setConfirmClear(true)}>
            <AlertTriangle size={16} /> 清空全部数据
          </button>
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-ink-mute">
            清空会删除本设备上所有人物、往来记录、提醒与导入历史，且无法恢复。
          </p>
        </div>

        <div className="h-8" />
      </div>

      {/* 恢复预览 */}
      <Sheet
        open={!!preview}
        onClose={() => setPreview(null)}
        title="确认恢复"
        subtitle={preview?.name}
        footer={
          <button
            className="btn-primary w-full"
            onClick={async () => {
              if (!preview) return
              try {
                const res = await restoreBackup(preview.file, mode)
                await ensureSeed()
                setPreview(null)
                toast(`已恢复：人物 ${res.persons}、往来 ${res.records}${res.skipped ? `，跳过 ${res.skipped}` : ''}`)
              } catch (e) {
                toast('恢复失败，文件可能已损坏')
              }
            }}
          >
            开始恢复
          </button>
        }
      >
        {preview && (
          <>
            <div className="rounded-md border border-line bg-paper-deep/40 p-3">
              <div className="text-[11px] text-ink-mute">备份时间</div>
              <div className="mt-0.5 text-[13px] text-ink">{new Date(preview.file.exportedAt).toLocaleString('zh-CN')}</div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-[11.5px] text-ink-soft">
                <div>人物 {preview.file.counts?.persons ?? 0}</div>
                <div>往来 {preview.file.counts?.records ?? 0}</div>
                <div>分组 {preview.file.counts?.families ?? 0}</div>
                <div>事件 {preview.file.counts?.eventTypes ?? 0}</div>
                <div>提醒 {preview.file.counts?.reminders ?? 0}</div>
                <div>批次 {preview.file.counts?.batches ?? 0}</div>
              </div>
            </div>

            <div className="mt-4">
              <div className="field-label">恢复方式</div>
              <div className="space-y-2">
                {[
                  { k: 'merge' as RestoreMode, t: '合并（推荐）', d: '保留现有数据，只补充备份中有、本机没有的记录。' },
                  { k: 'replace' as RestoreMode, t: '覆盖', d: '清空本机现有数据后完整还原备份，危险。' },
                ].map((o) => (
                  <button
                    key={o.k}
                    onClick={() => setMode(o.k)}
                    className={`w-full rounded-md border px-3 py-2.5 text-left ${
                      mode === o.k ? 'border-moss/50 bg-moss-pale' : 'border-line bg-paper-card'
                    }`}
                  >
                    <div className={`text-[13.5px] ${mode === o.k ? 'text-moss-deep' : 'text-ink'}`}>{o.t}</div>
                    <div className="mt-0.5 text-[11px] text-ink-mute">{o.d}</div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </Sheet>

      <Confirm
        open={confirmClear}
        title="清空全部数据？"
        desc={`将删除 ${counts?.persons ?? 0} 位人物、${counts?.records ?? 0} 条往来记录。此操作不可撤销，请务必先导出备份。`}
        danger
        confirmText="确认清空"
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => {
          await clearAllData()
          await ensureSeed()
          setConfirmClear(false)
          toast('数据已清空')
        }}
      />
    </div>
  )
}

export function buildBackupSizeText(cents: number) {
  return formatAmount(cents)
}
