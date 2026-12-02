import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { PageHeader } from '../components/ui'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-1.5 text-[12px] font-medium tracking-[0.14em] text-ink-mute">{title}</h2>
      <div className="space-y-2 text-[13px] leading-[1.75] text-ink-soft">{children}</div>
    </section>
  )
}

export function PrivacyPage() {
  const navigate = useNavigate()
  return (
    <div>
      <PageHeader
        title="隐私说明"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />
      <div className="px-4 pb-8 pt-4">
        <div className="flex items-start gap-3 rounded-lg border border-moss/25 bg-moss-pale px-4 py-3.5">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-moss" />
          <p className="text-[12.5px] leading-relaxed text-moss-deep">
            你的人物档案和人情往来记录默认保存在当前设备，不会自动上传到服务器。
          </p>
        </div>

        <Section title="数据存在哪里">
          <p>
            所有人物、往来记录、提醒、事件类型与导入历史，都保存在你当前浏览器的
            IndexedDB 本地数据库中。随账没有后端服务器，也没有账号系统。
          </p>
          <p>清除浏览器数据、卸载浏览器或重装系统，都会导致数据丢失。请定期在「备份与恢复」中导出 JSON 备份。</p>
        </Section>

        <Section title="关于跨设备">
          <p>
            随账部署在 GitHub Pages 上，它是纯静态托管，没有数据库。因此
            <strong className="font-medium text-ink">不同设备之间不会自动同步</strong>。
          </p>
          <p>如果你在手机和电脑上都要用，可以在一台设备导出 JSON，再到另一台设备用「合并」方式恢复。</p>
        </Section>

        <Section title="拍照识别（OCR）">
          <p>
            默认使用在浏览器内运行的开源 OCR 引擎（tesseract.js，中文简体语言包）。
            图片与识别结果都在本机内存中处理，不会上传到任何服务器。
          </p>
          <p>
            首次识别时需要联网下载识别引擎与语言包（约 20MB），之后由离线缓存复用。
            识别完成后，你可以在导入流程里删除原图。
          </p>
        </Section>

        <Section title="AI 识别">
          <p>
            拍照识别默认走 AI 视觉大模型，链路是：本机 → 自建中转（Cloudflare Worker）→ Google Gemini。
            这是唯一会把图片发出去的通道，且只有你点击「用 AI 识别」时才会发生：
            <strong className="font-medium text-ink">被选中的那张照片</strong>会经中转发送给模型，
            仅用于本次识别，不落盘、不留存。
            你也可以在「我的 → AI 识别设置」里关掉它，改用纯本机识别。
          </p>
          <p>
            密钥只保存在本机浏览器，不写入数据库，因此不会出现在 JSON 备份里。
            关闭开关或点「清除配置」即可随时回到纯本机识别。
          </p>
        </Section>

        <Section title="不会做的事">
          <p>· 不收集手机号、通讯录、位置等系统权限信息</p>
          <p>· 不把礼金金额、人物关系用于任何分析或推荐</p>
          <p>· 不在你未授权的情况下发送通知</p>
          <p>· 不将私人数据提交到 GitHub 仓库</p>
        </Section>

        <Section title="如何彻底删除">
          <p>「我的 → 备份与恢复 → 清空全部数据」会删除本机所有随账数据。</p>
          <p>也可以在浏览器设置中清除本站点的网站数据，效果相同。</p>
        </Section>
      </div>
    </div>
  )
}

export function AboutPage() {
  const navigate = useNavigate()
  return (
    <div>
      <PageHeader
        title="关于随账"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />
      <div className="px-4 pb-10 pt-6">
        <div className="flex flex-col items-center text-center">
          <Logo size={64} />
          <h1 className="display mt-3 text-[24px] font-semibold tracking-wide text-ink">随账</h1>
          <p className="mt-1 text-[11px] tracking-[0.2em] text-ink-mute">人情往来档案 · v1.0.0</p>
          <p className="mt-4 max-w-[300px] text-[12.5px] leading-[1.8] text-ink-soft">
            以人为中心，以关系为线索，以事件为记录单位，以礼金为往来数据。
          </p>
        </div>

        <div className="mt-8 space-y-4 text-[12.5px] leading-[1.85] text-ink-soft">
          <p>
            中国人的人情往来，往往不是记在账本上的数字，而是记在心里的分寸。
            谁在你结婚时来过，你在谁父亲的白事上出过力，十年前那笔礼金该还多少——
            这些事，靠记忆会淡，靠流水账又记不住。
          </p>
          <p>
            随账试着把这件事做好：先建立人物档案，记住他和你是什么关系、属于哪个家族；
            再把每一次往来挂在具体的人与具体的事件上。金额可以留空，因为人情不总是钱。
          </p>
          <p>多年以后，你依然能查到：某个人，在某件事上，和你之间发生过什么。</p>
        </div>

        <div className="mt-8 rounded-lg border border-line bg-paper-card px-4 py-3.5">
          <div className="text-[11px] tracking-[0.14em] text-ink-mute">技术</div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
            React + TypeScript + Vite · Tailwind CSS · Dexie (IndexedDB) · Recharts · tesseract.js · PWA
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-mute">
            纯前端、无后端、无账号。数据属于你，也只属于你。
          </p>
        </div>

        <p className="mt-8 text-center text-[10.5px] leading-relaxed text-ink-faint">
          愿每一份人情，都被温柔记住。
        </p>
      </div>
    </div>
  )
}
