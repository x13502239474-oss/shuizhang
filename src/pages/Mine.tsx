import { useLiveQuery } from 'dexie-react-hooks'
import {
  BarChart3, Bell, ChevronRight, CloudOff, Download, FolderTree, Info, ShieldCheck,
  Tags, UploadCloud, History, Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { Logo } from '../components/Logo'
import { PageHeader } from '../components/ui'

function MenuGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      {title && <div className="section-title">{title}</div>}
      <div className="divide-y divide-line/70 overflow-hidden rounded-lg border border-line bg-paper-card">{children}</div>
    </section>
  )
}

function MenuItem({
  icon, label, desc, to, onClick,
}: {
  icon: React.ReactNode
  label: string
  desc?: string
  to?: string
  onClick?: () => void
}) {
  const inner = (
    <>
      <span className="text-ink-mute">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] text-ink">{label}</span>
        {desc && <span className="mt-0.5 block text-[11px] text-ink-mute">{desc}</span>}
      </span>
      <ChevronRight size={16} className="text-ink-faint" />
    </>
  )
  const cls = 'flex w-full items-center gap-3 px-4 py-3 text-left active:bg-paper-deep/50'
  if (to) return <Link to={to} className={cls}>{inner}</Link>
  return <button className={cls} onClick={onClick}>{inner}</button>
}

export function MinePage() {
  const persons = useLiveQuery(() => db.persons.count(), [], 0)
  const records = useLiveQuery(() => db.records.count(), [], 0)
  const batches = useLiveQuery(() => db.batches.count(), [], 0)
  const lastBackup = useLiveQuery(async () => {
    const s = await db.settings.get('lastBackupAt')
    return (s?.value as number) ?? 0
  }, [], 0)

  return (
    <div>
      <PageHeader title="我的" subtitle="账本设置 · 数据管理 · 隐私" />

      <div className="px-4 pt-4">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-paper-card px-4 py-4">
          <Logo size={42} />
          <div className="min-w-0 flex-1">
            <div className="display text-[15px] font-semibold text-ink">随账</div>
            <div className="mt-0.5 text-[11px] text-ink-mute">
              {persons} 位人物 · {records} 条往来
            </div>
          </div>
          <div className="text-right text-[10.5px] leading-relaxed text-ink-faint">
            本地存储
            <br />
            {lastBackup ? `上次备份 ${new Date(lastBackup).toLocaleDateString('zh-CN')}` : '尚未备份'}
          </div>
        </div>

        <MenuGroup title="账本">
          <MenuItem icon={<BarChart3 size={18} />} label="统计分析" desc="年度、事件类型、人物排行" to="/stats" />
          <MenuItem icon={<Tags size={18} />} label="事件类型管理" desc="增删自定义事件，如「谢师宴」" to="/me/events" />
          <MenuItem icon={<FolderTree size={18} />} label="家庭分组管理" desc="父亲家族、母亲娘家等" to="/me/families" />
          <MenuItem icon={<Bell size={18} />} label="提醒设置" desc="生日、结婚纪念日" to="/me/reminders" />
          <MenuItem icon={<Sparkles size={18} />} label="AI 识别设置" desc="可选：用视觉大模型识别手写账本" to="/me/ai" />
        </MenuGroup>

        <MenuGroup title="数据">
          <MenuItem icon={<UploadCloud size={18} />} label="历史账本导入" desc="拍照识别 · Excel / CSV · 手动录入" to="/import" />
          <MenuItem icon={<History size={18} />} label="导入历史" desc={batches ? `${batches} 个批次，可撤销` : '暂无导入记录'} to="/import/history" />
          <MenuItem icon={<Download size={18} />} label="备份与恢复" desc="JSON 完整备份、CSV 导出" to="/me/backup" />
        </MenuGroup>

        <MenuGroup title="关于">
          <MenuItem icon={<ShieldCheck size={18} />} label="隐私说明" desc="数据在哪里、会不会上传" to="/me/privacy" />
          <MenuItem icon={<Info size={18} />} label="关于随账" to="/me/about" />
        </MenuGroup>

        <div className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-paper-deep/40 px-4 py-3">
          <CloudOff size={15} className="mt-0.5 shrink-0 text-ink-mute" />
          <p className="text-[11px] leading-relaxed text-ink-mute">
            随账部署在 GitHub Pages，没有云端数据库。数据只存在当前设备浏览器中，
            <span className="text-ink-soft">不会自动同步到其他设备</span>，更换设备或清理浏览器数据前请先导出 JSON 备份。
          </p>
        </div>

        <p className="py-6 text-center text-[10.5px] text-ink-faint">随账 v1.0 · 人情往来档案</p>
      </div>
    </div>
  )
}
