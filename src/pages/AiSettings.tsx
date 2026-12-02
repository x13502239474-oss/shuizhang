import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, Loader2, ShieldAlert, Sparkles, Trash2, Wifi, Zap } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PageHeader, Toggle } from '../components/ui'
import { useUI } from '../state/ui'
import {
  PROVIDERS,
  aiEndpointLabel,
  clearAiConfig,
  loadAiConfig,
  revokeAiConsent,
  saveAiConfig,
  testAiConnection,
  type AiConfig,
} from '../lib/aiOcr'

export function AiSettingsPage() {
  const navigate = useNavigate()
  const { toast } = useUI()
  const [cfg, setCfg] = useState<AiConfig>(() => loadAiConfig())
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const provider = useMemo(
    () => PROVIDERS.find((p) => p.id === cfg.providerId) ?? PROVIDERS[0],
    [cfg.providerId],
  )

  function patch(p: Partial<AiConfig>) {
    const next = { ...cfg, ...p }
    setCfg(next)
    saveAiConfig(next)
    setTestResult(null)
  }

  function pickProvider(id: string) {
    const p = PROVIDERS.find((x) => x.id === id)
    if (!p) return
    patch({ providerId: p.id, protocol: p.protocol, endpoint: p.endpoint, model: p.models[0]?.id ?? '' })
  }

  async function onTest() {
    if (!cfg.key.trim()) {
      toast('请先填写访问密钥')
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const r = await testAiConnection(cfg)
      setTestResult({ ok: true, msg: `连通正常 · ${r.model} · ${r.ms}ms` })
    } catch (e: any) {
      setTestResult({ ok: false, msg: e?.message ?? '连接失败' })
    } finally {
      setTesting(false)
    }
  }

  function onClear() {
    clearAiConfig()
    revokeAiConsent()
    const d = loadAiConfig()
    setCfg({ ...d, enabled: false, key: '' })
    setTestResult(null)
    toast('已清除 AI 配置与授权')
  }

  const ready = cfg.enabled && !!cfg.key.trim() && !!cfg.model.trim()

  return (
    <div>
      <PageHeader
        title="AI 识别设置"
        subtitle="已默认开启 · 可随时关闭"
        left={
          <button onClick={() => navigate(-1)} className="-mr-1 rounded-full p-1.5 text-ink-soft">
            <ArrowLeft size={19} />
          </button>
        }
      />

      <div className="px-4 pb-10 pt-4">
        <div className="rounded-lg border border-line bg-paper-card px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-moss-deep" />
            <span className="text-[13px] font-medium text-ink">拍照识别可以走视觉大模型</span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
            默认用本机的 Tesseract 识别，不上传任何图片。开启这里的通道后，导入页会多出
            「用 AI 识别」——手写账本和表格的准确率明显更高，但<span className="text-clay">图片会上传到服务商</span>。
          </p>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-paper-card px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] text-ink">启用 AI 识别</div>
            <div className="mt-0.5 text-[11px] text-ink-mute">
              {ready ? `已配置 · ${provider.label.split('（')[0]} · ${cfg.model}` : '关闭中，仅使用本地识别'}
            </div>
          </div>
          <Toggle on={cfg.enabled} onChange={(v) => patch({ enabled: v })} />
        </div>

        <div className="mt-5">
          <label className="field-label">服务商</label>
          <select className="input" value={provider.id} onChange={(e) => pickProvider(e.target.value)}>
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <div
            className={
              'mt-2 flex items-start gap-2 rounded-md px-3 py-2 text-[11px] leading-relaxed ' +
              (provider.domestic ? 'bg-moss-pale/50 text-moss-deep' : 'bg-clay-pale/40 text-clay')
            }
          >
            {provider.domestic ? <Zap size={13} className="mt-0.5 shrink-0" /> : <ShieldAlert size={13} className="mt-0.5 shrink-0" />}
            <span>{provider.hint}</span>
          </div>
        </div>

        <div className="mt-5">
          <label className="field-label">服务地址</label>
          <input
            className="input"
            placeholder="https://..."
            value={cfg.endpoint}
            onChange={(e) => patch({ endpoint: e.target.value })}
            spellCheck={false}
            autoCapitalize="off"
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
            一般不用改。填本机地址（如 <code>http://127.0.0.1:3001/v1</code>）可以接你自建的 FreeLLMAPI / Ollama。
          </p>
        </div>

        <div className="mt-5">
          <label className="field-label">访问密钥</label>
          <div className="relative">
            <input
              className="input pr-10"
              type={showKey ? 'text' : 'password'}
              placeholder={provider.protocol === 'gemini' ? 'AIza... 或代理访问令牌' : '服务商控制台创建的 API Key'}
              value={cfg.key}
              onChange={(e) => patch({ key: e.target.value })}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-mute"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? '隐藏' : '显示'}
            >
              {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
            只保存在本机浏览器，不写入数据库，<span className="text-ink-soft">不会进入 JSON 备份</span>，也不会上传到 GitHub。
          </p>
        </div>

        <div className="mt-5">
          <label className="field-label">模型</label>
          {provider.models.length > 0 ? (
            <select className="input" value={cfg.model} onChange={(e) => patch({ model: e.target.value })}>
              {provider.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              {!provider.models.some((m) => m.id === cfg.model) && <option value={cfg.model}>{cfg.model}</option>}
            </select>
          ) : (
            <input
              className="input"
              placeholder="模型 id，例如 glm-4v-flash"
              value={cfg.model}
              onChange={(e) => patch({ model: e.target.value.trim() })}
              spellCheck={false}
              autoCapitalize="off"
            />
          )}
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
            当前接口：{aiEndpointLabel(cfg)} · {provider.protocol === 'gemini' ? 'Gemini 原生协议' : 'OpenAI 兼容协议'}
          </p>
        </div>

        <div className="mt-5 flex gap-2">
          <button className="btn-primary flex-1 py-2.5" onClick={onTest} disabled={testing}>
            {testing ? <Loader2 size={15} className="animate-spin" /> : <Wifi size={15} />}
            {testing ? '测试中…' : '测试连接'}
          </button>
          <button className="btn-ghost px-4 py-2.5" onClick={onClear} aria-label="清除配置">
            <Trash2 size={15} />
          </button>
        </div>

        {testResult && (
          <div
            className={
              'mt-3 flex items-start gap-2 rounded-md border px-3 py-2.5 text-[11.5px] leading-relaxed ' +
              (testResult.ok
                ? 'border-moss/30 bg-moss-pale/40 text-moss-deep'
                : 'border-clay/30 bg-clay-pale/40 text-clay')
            }
          >
            {testResult.ok ? <Check size={14} className="mt-0.5 shrink-0" /> : <ShieldAlert size={14} className="mt-0.5 shrink-0" />}
            <span>{testResult.msg}</span>
          </div>
        )}

        <div className="mt-6 rounded-lg border border-line bg-paper-deep/40 px-4 py-3.5">
          <div className="text-[11px] tracking-[0.14em] text-ink-mute">隐私</div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
            点「用 AI 识别」时，只有你选中的那张图片会发给服务商，用于本次识别；本应用不保存图片副本到服务器，
            识别完成后你仍可在校对页删除原图。关闭此开关即回到纯本机识别。
          </p>
        </div>
      </div>
    </div>
  )
}
