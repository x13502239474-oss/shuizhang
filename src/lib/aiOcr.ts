/* ============================================================
 * AI 视觉识别通道（可选）
 * - 默认关闭。开启后由用户主动点击「用 AI 识别」才会上传图片
 * - 图片直传用户自己配置的服务地址（官方或自建反代）
 * - 密钥只存本机 localStorage，不写入数据库，因此不会进 JSON 备份
 * ============================================================ */

import type { Direction, DraftRecord } from '../types'
import { KINSHIP_OPTIONS } from '../types'
import { uid } from './utils'

export interface AiConfig {
  enabled: boolean
  /** 服务地址，留空用官方 */
  endpoint: string
  /** 访问密钥：官方 Key，或自建反代的访问令牌 */
  key: string
  /** 模型名 */
  model: string
}

export const OFFICIAL_ENDPOINT = 'https://generativelanguage.googleapis.com'

export const AI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite · 推荐，快且省额度' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash · 更准，偶尔 503' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite · 备用' },
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest · 跟随最新' },
]

const LS_KEY = 'shuizhang:ai'
const LS_CONSENT = 'shuizhang:ai-consent'

export const DEFAULT_AI: AiConfig = {
  enabled: false,
  endpoint: '',
  key: '',
  model: 'gemini-3.5-flash-lite',
}

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { ...DEFAULT_AI }
    const v = JSON.parse(raw)
    return { ...DEFAULT_AI, ...v }
  } catch {
    return { ...DEFAULT_AI }
  }
}

export function saveAiConfig(cfg: AiConfig) {
  localStorage.setItem(LS_KEY, JSON.stringify(cfg))
}

export function clearAiConfig() {
  localStorage.removeItem(LS_KEY)
}

export function hasAiConsent(): boolean {
  return localStorage.getItem(LS_CONSENT) === '1'
}

export function grantAiConsent() {
  localStorage.setItem(LS_CONSENT, '1')
}

export function revokeAiConsent() {
  localStorage.removeItem(LS_CONSENT)
}

export function aiReady(cfg: AiConfig): boolean {
  return !!cfg.enabled && !!cfg.key.trim() && !!cfg.model.trim()
}

export function aiEndpointLabel(cfg: AiConfig): string {
  const ep = (cfg.endpoint || '').trim()
  if (!ep || ep === OFFICIAL_ENDPOINT) return 'Google 官方'
  try {
    return new URL(ep).host
  } catch {
    return ep
  }
}

/* ---------- 识别结果结构 ---------- */

interface AiRecord {
  name?: string
  relation?: string
  date?: string
  eventType?: string
  event?: string
  reason?: string
  amountCents?: number | string | null
  amount?: number | string | null
  direction?: string
  note?: string
  confidence?: number
  issues?: string[]
}

interface AiPayload {
  ocrText?: string
  records?: AiRecord[]
}

export interface AiOcrResult {
  ocrText: string
  records: AiRecord[]
  /** 接口返回的原始 JSON，便于排错 */
  raw: unknown
}

/* ---------- 请求 ---------- */

function buildPrompt(eventNames: string[]): string {
  const ev = eventNames.length ? eventNames : ['婚礼', '满月', '乔迁', '丧葬', '生日', '其他']
  return `你是中国传统人情账本的录入员。请仔细识别图片里的每一行记录，逐行输出。

要求：
1. 先输出 ocrText：图片里所有文字，按行原样转写，不要改写、不要补全、不要翻译、不要漏行。
2. 再输出 records：把每一行拆成结构化字段。
3. 字段规则：
   - name：姓名或称谓（如"三叔""表姐""老李"原样保留）
   - relation：亲属关系，仅在原文明确写出时才填（如"表哥""舅舅""同事""邻居"），否则空字符串
   - date：YYYY-MM-DD；原文没有年份或缺日期就填空字符串，绝对不要猜
   - eventType：只能从 ${JSON.stringify(ev)} 里选一个
   - reason：原文里的事件描述（如"儿子结婚"），没有就空字符串
   - amountCents：金额换算成整数分（1000元 = 100000），没有金额填 null
   - direction："out" 表示我送出，"in" 表示我收到；原文写"收"才是 in，没写就默认 out
   - note：其它补充信息，没有就空字符串
   - confidence：0 到 1，你对这行识别的把握
   - issues：字符串数组，写出不确定的地方（如"缺少年份"），没有就空数组
4. 表格类账本请按行还原，不要合并行。
5. 只输出 JSON，不要 markdown 代码块，不要任何解释。

输出格式：
{"ocrText":"第一行\\n第二行","records":[{"name":"","relation":"","date":"","eventType":"","reason":"","amountCents":null,"direction":"out","note":"","confidence":0,"issues":[]}]}`
}

export class AiError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

function explainError(status: number, body: string): AiError {
  let detail = ''
  try {
    const j = JSON.parse(body)
    detail = String(j?.error?.message ?? '')
  } catch {
    detail = body.slice(0, 200)
  }
  if (status === 401 || status === 403) {
    return new AiError('auth', '密钥无效或无权访问。请检查 Key 是否填对、是否已开通该模型。')
  }
  if (status === 404) {
    return new AiError('model', `模型不可用：${detail || '该模型可能已下线'}。请在设置里换一个模型。`)
  }
  if (status === 429) {
    return new AiError('quota', `免费额度已用完：${detail || '请稍后再试或换模型'}`)
  }
  if (status === 503) {
    return new AiError('busy', '模型当前负载过高，稍等几秒再试，或换一个 lite 模型。')
  }
  return new AiError('http', `请求失败（HTTP ${status}）${detail ? '：' + detail : ''}`)
}

async function postGenerate(
  cfg: AiConfig,
  body: unknown,
  signal?: AbortSignal,
): Promise<any> {
  const base = (cfg.endpoint || OFFICIAL_ENDPOINT).trim().replace(/\/+$/, '')
  const url = `${base}/v1beta/models/${encodeURIComponent(cfg.model.trim())}:generateContent`
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.key.trim(),
      },
      body: JSON.stringify(body),
      signal,
    })
  } catch (e) {
    if ((e as any)?.name === 'AbortError') throw new AiError('abort', '已取消')
    throw new AiError(
      'network',
      '连不上服务地址。国内网络直连 Google 会失败，需要开启加速器，或把「服务地址」改成你自建的代理地址。',
    )
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw explainError(res.status, text)
  }
  return res.json()
}

/** 测试连通性：发一条极短的纯文本请求 */
export async function testAiConnection(cfg: AiConfig): Promise<{ ms: number; model: string }> {
  const t0 = Date.now()
  const json = await postGenerate(cfg, {
    contents: [{ role: 'user', parts: [{ text: '回复一个字：好' }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 8 },
  })
  const text = (json?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('')
  if (!text) {
    const blocked = json?.promptFeedback?.blockReason
    throw new AiError('empty', blocked ? `请求被拦截：${blocked}` : '接口没有返回内容')
  }
  return { ms: Date.now() - t0, model: cfg.model }
}

/* ---------- 识别 ---------- */

function stripDataUrl(dataUrl: string): { mime: string; data: string } {
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl)
  if (m) return { mime: m[1], data: m[2] }
  return { mime: 'image/jpeg', data: dataUrl }
}

function parseJsonLoose(text: string): AiPayload {
  let s = text.trim()
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim()
  const i = s.indexOf('{')
  const j = s.lastIndexOf('}')
  if (i >= 0 && j > i) s = s.slice(i, j + 1)
  return JSON.parse(s)
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? Math.round(n) : null
}

function normDate(v: unknown): string {
  const s = String(v ?? '').trim()
  if (!s) return ''
  const m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(s)
  if (!m) return ''
  const y = m[1]
  const mo = m[2].padStart(2, '0')
  const d = m[3].padStart(2, '0')
  return `${y}-${mo}-${d}`
}

/** 把模型给的「关系」归一化到我们的称谓表；只是重复称谓则留空 */
export function normalizeRelation(name: string, relation: string): string {
  const r = (relation || '').trim()
  if (!r) return ''
  if (r === (name || '').trim()) return ''
  const exact = KINSHIP_OPTIONS.find((k) => k === r)
  if (exact) return exact
  const bare = r.replace(/^(大|二|三|四|五|小|老|阿)/, '')
  const byBare = KINSHIP_OPTIONS.find((k) => k === bare || k === bare + bare.slice(-1))
  if (byBare) return byBare
  const contains = KINSHIP_OPTIONS.filter((k) => k.length >= 2 && (r.includes(k) || k.includes(bare)))
  if (contains.length) return contains.sort((a, b) => b.length - a.length)[0]
  return r
}

export function aiRecordsToDrafts(
  result: AiOcrResult,
  opts: { sourceImage?: string; eventNames: string[]; fallbackDirection?: Direction },
): DraftRecord[] {
  const out: DraftRecord[] = []
  for (const r of result.records) {
    const name = String(r.name ?? '').trim()
    const amountCents = num(r.amountCents ?? r.amount)
    const dirRaw = String(r.direction ?? '').trim().toLowerCase()
    const direction: Direction = dirRaw === 'in' || dirRaw === 'incoming' ? 'in' : 'out'
    const eventType = String(r.eventType ?? r.event ?? '').trim()
    const date = normDate(r.date)
    const issues: string[] = Array.isArray(r.issues) ? r.issues.map((x) => String(x)) : []
    if (!name) issues.push('未识别到姓名')
    if (!date && !issues.some((s) => s.includes('日期'))) issues.push('缺少日期')
    if (!eventType) issues.push('未能判断事件类型，请手动选择')
    if (!opts.eventNames.includes(eventType) && eventType) {
      issues.push(`事件类型「${eventType}」不在预设中`)
    }
    out.push({
      id: uid(),
      raw: [name, r.relation, date, eventType, r.reason].filter(Boolean).join(' '),
      name,
      relation: normalizeRelation(name, String(r.relation ?? '')),
      date,
      eventType: opts.eventNames.includes(eventType) ? eventType : opts.eventNames[0] ?? '其他',
      reason: String(r.reason ?? '').trim(),
      amountCents,
      direction,
      note: String(r.note ?? '').trim(),
      issues,
      unparsed: '',
      sourceImage: opts.sourceImage,
      manual: {},
      auto: {},
      matchState: 'none',
      matchPersonId: null,
      valid: !!name,
      directionAssumed: !dirRaw,
    })
  }
  return out
}

/** 识别单张图片 */
export async function recognizeWithAI(
  dataUrl: string,
  cfg: AiConfig,
  eventNames: string[],
): Promise<AiOcrResult> {
  const { mime, data } = stripDataUrl(dataUrl)
  const json = await postGenerate(cfg, {
    contents: [
      {
        role: 'user',
        parts: [{ text: buildPrompt(eventNames) }, { inline_data: { mime_type: mime, data } }],
      },
    ],
    generationConfig: { temperature: 0, responseMimeType: 'application/json' },
  })

  const cand = json?.candidates?.[0]
  const text = (cand?.content?.parts ?? []).map((p: any) => p.text ?? '').join('')
  if (!text) {
    const blocked = json?.promptFeedback?.blockReason
    if (blocked) throw new AiError('blocked', `图片被安全策略拦截：${blocked}`)
    throw new AiError('empty', '接口没有返回内容，请重试')
  }
  let payload: AiPayload
  try {
    payload = parseJsonLoose(text)
  } catch {
    throw new AiError('parse', '模型返回的不是合法 JSON，请重试或换模型')
  }
  const records = Array.isArray(payload.records) ? payload.records : []
  return {
    ocrText: String(payload.ocrText ?? '').trim(),
    records,
    raw: payload,
  }
}
