/* ============================================================
 * 人情账本解析器
 * 目标：把「张三 表哥 2024年5月1日 儿子结婚 1000元」这类简略账本
 * 解析为结构化记录；对不确定的信息一律标记待确认，绝不擅自补全。
 * 纯函数，无浏览器依赖，便于单元测试。
 * ============================================================ */

import type { Direction, DraftRecord } from '../types.ts'
import { cnNumeralToNumber } from './money.ts'
import { todayISO } from './date.ts'

/* ---------------- 词典 ---------------- */

/** 关系称谓（长词优先匹配） */
const RELATION_ALIASES: { label: string; words: string[] }[] = [
  { label: '伯父', words: ['大伯', '伯父', '伯伯'] },
  { label: '伯母', words: ['伯母', '大妈'] },
  { label: '叔叔', words: ['叔叔', '叔父', '小叔', '叔'] },
  { label: '婶婶', words: ['婶婶', '婶母', '婶'] },
  { label: '姑姑', words: ['姑姑', '姑妈', '姑母', '姑'] },
  { label: '姑父', words: ['姑父', '姑丈'] },
  { label: '舅舅', words: ['舅舅', '舅父', '娘舅', '舅'] },
  { label: '舅妈', words: ['舅妈', '舅母'] },
  { label: '阿姨', words: ['阿姨', '姨妈', '姨母', '姨'] },
  { label: '姨父', words: ['姨父', '姨丈'] },
  { label: '父亲', words: ['父亲', '爸爸', '老爸', '爸'] },
  { label: '母亲', words: ['母亲', '妈妈', '老妈', '妈'] },
  { label: '爷爷', words: ['爷爷', '祖父'] },
  { label: '奶奶', words: ['奶奶', '祖母'] },
  { label: '外公', words: ['外公', '姥爷', '外祖父'] },
  { label: '外婆', words: ['外婆', '姥姥', '外祖母'] },
  { label: '岳父', words: ['岳父', '老丈人', '丈人'] },
  { label: '岳母', words: ['岳母', '丈母娘'] },
  { label: '公公', words: ['公公'] },
  { label: '婆婆', words: ['婆婆'] },
  { label: '连襟', words: ['连襟'] },
  { label: '妯娌', words: ['妯娌'] },
  { label: '表哥', words: ['表哥'] },
  { label: '表姐', words: ['表姐'] },
  { label: '表弟', words: ['表弟'] },
  { label: '表妹', words: ['表妹'] },
  { label: '堂哥', words: ['堂哥'] },
  { label: '堂姐', words: ['堂姐'] },
  { label: '堂弟', words: ['堂弟'] },
  { label: '堂妹', words: ['堂妹'] },
  { label: '兄弟', words: ['兄弟', '兄长', '大哥', '二哥', '老弟'] },
  { label: '姐妹', words: ['姐妹', '大姐', '二姐'] },
  { label: '哥哥', words: ['哥哥', '大哥', '哥'] },
  { label: '姐姐', words: ['姐姐', '姐'] },
  { label: '弟弟', words: ['弟弟', '弟'] },
  { label: '妹妹', words: ['妹妹', '妹'] },
  { label: '儿子', words: ['儿子'] },
  { label: '女儿', words: ['女儿'] },
  { label: '女婿', words: ['女婿'] },
  { label: '儿媳', words: ['儿媳', '媳妇'] },
  { label: '侄子', words: ['侄子'] },
  { label: '侄女', words: ['侄女'] },
  { label: '外甥', words: ['外甥'] },
  { label: '外甥女', words: ['外甥女'] },
  { label: '孙子', words: ['孙子'] },
  { label: '孙女', words: ['孙女'] },
  { label: '朋友', words: ['朋友', '好友', '哥们', '兄弟伙'] },
  { label: '同事', words: ['同事', '工友'] },
  { label: '邻居', words: ['邻居', '街坊', '隔壁'] },
  { label: '同学', words: ['同学'] },
  { label: '生意伙伴', words: ['生意伙伴', '合作伙伴', '合伙人', '客户', '供应商'] },
  { label: '领导', words: ['领导', '老板', '上司', '经理', '主任'] },
  { label: '战友', words: ['战友'] },
  { label: '老乡', words: ['老乡'] },
  { label: '师兄弟', words: ['师兄', '师姐', '师弟', '师妹', '师傅', '师父', '老师'] },
  { label: '亲家', words: ['亲家'] },
  { label: '干亲', words: ['干爹', '干妈', '干儿子', '干女儿'] },
  { label: '房东', words: ['房东', '租客'] },
]

/** 事件类型关键词（顺序即优先级） */
const EVENT_RULES: { name: string; kws: string[] }[] = [
  { name: '订婚', kws: ['订婚', '定亲', '文定', '下聘'] },
  { name: '满月', kws: ['满月酒', '满月'] },
  { name: '百日', kws: ['百日宴', '百日', '百天'] },
  { name: '周岁', kws: ['周岁', '抓周', '一岁'] },
  { name: '婚礼', kws: ['结婚', '婚礼', '婚宴', '喜酒', '娶亲', '出嫁', '添箱', '回门', '婚'] },
  { name: '生育', kws: ['生孩子', '生小孩', '生子', '生女', '添丁', '出生', '喜得', '顺产', '剖腹', '添喜', '生了'] },
  { name: '祝寿', kws: ['祝寿', '大寿', '寿宴', '做寿', '过寿', '寿诞', '寿'] },
  { name: '生日', kws: ['生日', '过生', '诞辰'] },
  { name: '乔迁', kws: ['乔迁', '新房', '新居', '搬家', '入伙', '进宅', '新家', '买房', '交房'] },
  { name: '丧葬', kws: ['丧事', '白事', '去世', '过世', '逝世', '病故', '葬礼', '出殡', '追悼', '吊唁', '辞世', '走了', '丧'] },
  { name: '探病', kws: ['探病', '住院', '看病', '探望', '手术', '生病'] },
  { name: '升学', kws: ['升学', '考上', '大学', '高考', '中考', '研究生', '读研', '留学', '金榜', '录取', '状元'] },
  { name: '升职', kws: ['升职', '升迁', '提拔', '高升', '调任'] },
  { name: '节日', kws: ['春节', '中秋', '端午', '过年', '拜年', '走访', '元旦', '元宵', '重阳', '国庆', '节日', '年礼'] },
]

/** 事由的主语标记：儿子结婚 / 父亲去世 / 新房入伙 */
const SUBJECT_MARKERS = [
  '儿子', '女儿', '父亲', '母亲', '爸爸', '妈妈', '爷爷', '奶奶', '外公', '外婆',
  '老婆', '老公', '媳妇', '妻子', '丈夫', '爱人', '孙子', '孙女', '外孙', '女婿', '儿媳',
  '弟弟', '妹妹', '哥哥', '姐姐', '本人', '自己', '家里', '新房', '新居', '孩子', '小孩',
  '双胞胎', '父母', '岳父', '岳母', '公公', '婆婆', '亲家', '侄子', '侄女', '外甥',
]

const DIRECTION_IN = ['收到', '收礼', '收了', '我收', '进账', '收入', '来礼', '收到的', '收下', '收']
const DIRECTION_OUT = [
  '送出', '送礼', '随礼', '我送', '出礼', '上礼', '随份子', '出了', '送去', '封了',
  '包了', '给了', '回礼', '还礼', '补礼', '送',
]

/* ---------------- 文本归一化 ---------------- */

export function normalizeText(input: string): string {
  let s = input
  // 全角数字/字母 → 半角
  s = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  s = s.replace(/[Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  // 全角标点
  s = s.replace(/[：]/g, ':').replace(/[，]/g, ',').replace(/[、；;]/g, ' ')
  s = s.replace(/[。]/g, ' ')
  s = s.replace(/[．]/g, '.')
  s = s.replace(/[（]/g, '(').replace(/[）]/g, ')')
  s = s.replace(/[\u3000\t]/g, ' ')
  s = s.replace(/[\u200b-\u200f\ufeff]/g, '')
  // OCR 常在汉字之间插入空格：去掉汉字间空格，便于位置解析
  s = s.replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '')
  s = s.replace(/\s{2,}/g, ' ')
  return s
}

/* ---------------- 单项提取 ---------------- */

export interface DateHit {
  iso: string
  certain: boolean
  raw: string
  index: number
  length: number
  issue?: string
}

export function extractDate(text: string, fallbackYear?: number): DateHit | null {
  const patterns: { re: RegExp; kind: 'full' | 'noyear' | 'noday' }[] = [
    { re: /(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?/, kind: 'full' },
    { re: /(\d{4})(\d{2})(\d{2})(?!\d)/, kind: 'full' },
    { re: /(\d{1,2})\s*月\s*(\d{1,2})\s*日?/, kind: 'noyear' },
    { re: /(\d{4})\s*年\s*(\d{1,2})\s*月(?!\s*\d)/, kind: 'noday' },
  ]
  for (const { re, kind } of patterns) {
    const m = re.exec(text)
    if (!m) continue
    let y: number, mo: number, d: number
    if (kind === 'full') {
      y = Number(m[1]); mo = Number(m[2]); d = Number(m[3])
    } else if (kind === 'noyear') {
      y = fallbackYear ?? new Date().getFullYear(); mo = Number(m[1]); d = Number(m[2])
    } else {
      y = Number(m[1]); mo = Number(m[2]); d = 1
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue
    if (y < 1900 || y > 2200) continue
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return {
      iso,
      certain: kind === 'full',
      raw: m[0],
      index: m.index,
      length: m[0].length,
      issue: kind === 'noyear' ? '原文缺少年份，已按当前年份推算' : kind === 'noday' ? '原文缺少具体日，暂记为 1 日' : undefined,
    }
  }
  // 农历日期：无法可靠换算，保留原文并标记
  const lunar = /([正冬腊一二三四五六七八九十]{1,2})月([初廿][一二三四五六七八九十]{1,2})/.exec(text)
  if (lunar) {
    return {
      iso: '',
      certain: false,
      raw: lunar[0],
      index: lunar.index,
      length: lunar[0].length,
      issue: '识别到农历日期，请手动确认为公历日期',
    }
  }
  return null
}

export interface AmountHit {
  cents: number
  raw: string
  index: number
  length: number
  confident: boolean
}

export function extractAmount(text: string): AmountHit | null {
  const candidates: AmountHit[] = []

  const push = (raw: string, index: number, value: number, confident: boolean) => {
    if (!Number.isFinite(value) || value <= 0) return
    candidates.push({ raw, index, length: raw.length, cents: Math.round(value * 100), confident })
  }

  // 1) ¥1200 / ￥1,200.5
  let m: RegExpExecArray | null
  const reCur = /[¥￥]\s*([\d,]+(?:\.\d{1,2})?)/g
  while ((m = reCur.exec(text))) {
    push(m[0], m.index, Number(m[1].replace(/,/g, '')), true)
  }
  // 2) 1200元 / 1,200块 / 1200 元整
  const reYuan = /([\d,]+(?:\.\d{1,2})?)\s*(?:元整|元|圆|块钱|块)/g
  while ((m = reYuan.exec(text))) {
    push(m[0], m.index, Number(m[1].replace(/,/g, '')), true)
  }
  // 3) 礼金: 1200
  const reLabel = /(?:礼金|金额|钱数|随礼|红包)\s*:?\s*([\d,]+(?:\.\d{1,2})?)/g
  while ((m = reLabel.exec(text))) {
    push(m[0], m.index, Number(m[1].replace(/,/g, '')), true)
  }
  // 4) 中文数字 + 元/块：一千 / 五百元 / 壹仟
  const reCn = /([零〇一壹二贰两三四五六七八九玖十拾百佰千仟万萬]{2,})\s*(?:元|圆|块)?/g
  while ((m = reCn.exec(text))) {
    const val = cnNumeralToNumber(m[1])
    if (val && val >= 10) push(m[0], m.index, val, true)
  }
  // 5) 兜底：独立数字（≥2 位），取最大
  const reBare = /(?<![\d.月年日])(\d{2,7}(?:\.\d{1,2})?)(?![\d.月年日])/g
  while ((m = reBare.exec(text))) {
    push(m[0], m.index, Number(m[1].replace(/,/g, '')), false)
  }

  if (!candidates.length) return null
  const confident = candidates.filter((c) => c.confident)
  if (confident.length) {
    confident.sort((a, b) => b.cents - a.cents)
    return confident[0]
  }
  // 全为裸数字：若只有一个且金额合理，视为可信
  if (candidates.length === 1 && candidates[0].cents >= 5000) {
    return { ...candidates[0], confident: true }
  }
  candidates.sort((a, b) => b.cents - a.cents)
  return candidates[0]
}

export interface DirectionHit {
  direction: Direction
  raw: string
  index: number
  assumed: boolean
}

export function extractDirection(text: string): DirectionHit {
  const findIn = DIRECTION_IN.map((w) => ({ w, i: text.indexOf(w) })).filter((x) => x.i >= 0)
  const findOut = DIRECTION_OUT.map((w) => ({ w, i: text.indexOf(w) })).filter((x) => x.i >= 0)
  findIn.sort((a, b) => a.i - b.i || b.w.length - a.w.length)
  findOut.sort((a, b) => a.i - b.i || b.w.length - a.w.length)
  if (findIn.length && (!findOut.length || findIn[0].i <= findOut[0].i)) {
    return { direction: 'in', raw: findIn[0].w, index: findIn[0].i, assumed: false }
  }
  if (findOut.length) {
    return { direction: 'out', raw: findOut[0].w, index: findOut[0].i, assumed: false }
  }
  return { direction: 'out', raw: '', index: -1, assumed: true }
}

export interface RelationHit {
  label: string
  raw: string
  index: number
  length: number
}

export function findRelation(text: string): RelationHit | null {
  let best: RelationHit | null = null
  for (const { label, words } of RELATION_ALIASES) {
    for (const w of words) {
      const i = text.indexOf(w)
      if (i < 0) continue
      if (!best || i < best.index || (i === best.index && w.length > best.length)) {
        best = { label, raw: w, index: i, length: w.length }
      }
    }
  }
  return best
}

export interface EventHit {
  name: string
  keyword: string
  index: number
  length: number
}

export function findEvent(text: string): EventHit | null {
  let best: EventHit | null = null
  for (const { name, kws } of EVENT_RULES) {
    for (const kw of kws) {
      const i = text.indexOf(kw)
      if (i < 0) continue
      if (!best || i < best.index || (i === best.index && kw.length > best.length)) {
        best = { name, keyword: kw, index: i, length: kw.length }
      }
    }
  }
  return best
}

function findSubjectIndex(text: string, limit: number): number {
  let best = -1
  for (const s of SUBJECT_MARKERS) {
    const i = text.indexOf(s)
    if (i >= 0 && i < limit && (best < 0 || i < best)) best = i
  }
  return best
}

const CN_NAME_RE = /[\u4e00-\u9fa5]/
function cleanName(s: string): string {
  return s
    .replace(/[^\u4e00-\u9fa5·a-zA-Z]/g, '')
    .replace(/^(的|给|和|与|跟)/, '')
    .trim()
}

/** 常见称谓后缀，用于把「陈总生意伙伴」切成「陈总」+「生意伙伴」 */
const TITLE_SUFFIXES = [
  '老师', '师傅', '先生', '女士', '经理', '主任', '书记', '局长', '科长', '处长',
  '老板', '医生', '教授', '总', '哥', '姐', '叔', '姨', '伯', '婶', '婆', '公', '爷', '奶',
]

function findTitleCut(name: string): number {
  for (let i = 1; i < name.length; i++) {
    for (const t of TITLE_SUFFIXES) {
      if (name.startsWith(t, i)) return i + t.length
    }
  }
  return 0
}

/** 表头 / 合计 / 备注等噪声行 */
const NOISE_RE = /^(合计|总计|共计|小计|总支出|总收入|总额|累计|以上|以下|备注|说明|注[:：]|记账|账本|人情账)/

function isNoiseLine(line: string): boolean {
  const s = line.replace(/^[\s,，。:：]+/, '')
  if (NOISE_RE.test(s)) return true
  return false
}

/* ---------------- 行解析 ---------------- */

export interface ParseOptions {
  /** 缺少年份时使用的年份 */
  fallbackYear?: number
  /** 已知事件类型名称，用于优先匹配 */
  eventTypeNames?: string[]
  /** 默认送收方向 */
  defaultDirection?: Direction
  /** 来源图片编号 */
  sourceImage?: string
}

export function parseLine(line: string, opts: ParseOptions = {}): DraftRecord | null {
  const original = line.trim()
  if (!original) return null
  if (isNoiseLine(original)) return null
  const text0 = normalizeText(original)
  if (!text0.replace(/\s/g, '')) return null

  let rest = text0
  const issues: string[] = []
  let unparsed = ''

  /* 日期 */
  const dateHit = extractDate(rest, opts.fallbackYear)
  if (dateHit) {
    rest = rest.slice(0, dateHit.index) + ' ' + rest.slice(dateHit.index + dateHit.length)
    if (dateHit.issue) issues.push(dateHit.issue)
  } else {
    issues.push('缺少日期，请补填')
  }

  /* 金额 */
  const amtHit = extractAmount(rest)
  let amountCents: number | null = null
  let amountRaw = ''
  if (amtHit) {
    amountCents = amtHit.cents
    amountRaw = amtHit.raw
    rest = rest.slice(0, amtHit.index) + ' ' + rest.slice(amtHit.index + amtHit.length)
    if (!amtHit.confident) issues.push('金额为推测值，请核对')
  }

  /* 送 / 收 */
  const dirHit = extractDirection(rest)
  const direction: Direction = dirHit.assumed
    ? (opts.defaultDirection ?? 'out')
    : dirHit.direction
  if (dirHit.raw) {
    rest = rest.slice(0, dirHit.index) + ' ' + rest.slice(dirHit.index + dirHit.raw.length)
  }

  /* 关系 / 事件 */
  const rel0 = findRelation(rest)
  const ev = findEvent(rest)
  const evName = ev ? ev.name : ''
  const subjIdx = findSubjectIndex(rest, ev ? ev.index : rest.length)

  // 关系必须是「人的称谓」，若它出现在事由主语之后（如「老李儿子考上大学」），则不属于关系
  const rel = rel0 && subjIdx >= 0 && rel0.index >= subjIdx ? null : rel0

  /* 姓名与事由的切分 */
  const nameEndCandidates: number[] = []
  if (rel) nameEndCandidates.push(rel.index)
  if (ev) nameEndCandidates.push(ev.index)
  if (subjIdx >= 0) nameEndCandidates.push(subjIdx)
  let nameEnd = nameEndCandidates.length ? Math.min(...nameEndCandidates) : rest.length

  let name = cleanName(rest.slice(0, nameEnd))
  let relation = rel ? rel.label : ''
  let tailReason = ''

  // 无任何线索且姓名过长：按称谓或前 2 字切分，剩余并入事由
  if (nameEnd === rest.length && name.length > 4) {
    const cut = findTitleCut(name)
    const useLen = cut > 0 ? cut : 2
    tailReason = rest.slice(useLen).replace(/^[\s,，:、]+/, '')
    nameEnd = useLen
    name = cleanName(rest.slice(0, useLen))
    issues.push('姓名与事由未明确分隔，请核对')
  }

  // 称谓即姓名：三叔 / 表姐 / 老王
  if (rel && (name.length === 0 || name.length === 1)) {
    name = cleanName(rest.slice(0, rel.index + rel.length))
    nameEnd = rel.index + rel.length
    if (name === rel.raw) issues.push('姓名为称谓，请补全真实姓名')
  }

  let reasonStart = nameEnd
  if (rel && rel.index + rel.length > reasonStart) reasonStart = rel.index + rel.length
  if (subjIdx >= 0 && subjIdx >= reasonStart) reasonStart = subjIdx
  else if (ev && ev.index >= reasonStart) reasonStart = Math.min(reasonStart, ev.index)

  let reason = (tailReason + rest.slice(reasonStart)).replace(/^[\s,，:、]+/, '').trim()
  reason = reason.replace(/^(的|喜事|办|办喜事)/, '').trim()
  reason = reason.replace(/^[,，.。:;；\-—]+|[,，.。:;；\-—]+$/g, '').trim()

  // 事由与事件类型重复时清空，避免冗余
  if (reason && (reason === ev?.keyword || reason === evName)) reason = ''

  if (!ev && reason) issues.push('未能判断事件类型，请手动选择')
  if (reason.length > 24) {
    reason = reason.slice(0, 24)
    issues.push('事由过长已截断')
  }

  /* 残留文字 */
  let residual = text0
  for (const frag of [dateHit?.raw, amountRaw, dirHit.raw, name, rel?.raw, reason, tailReason, ev?.keyword]) {
    if (frag) residual = residual.replace(frag, ' ')
  }
  unparsed = residual.replace(/[\s,，.。:;；\-—_0-9]/g, '').trim()
  if (unparsed.length > 0) issues.push('存在未识别的文字')

  /* 有效性判断 */
  const hasName = !!name && CN_NAME_RE.test(name)
  const hasMoney = amountCents !== null
  // 既没有事件、也没有关系、也没有金额：大概率是标题或无关文字
  if (!ev && !rel && !hasMoney && subjIdx < 0) return null
  if (!hasName && !hasMoney) return null
  if (!hasName) issues.push('未识别到姓名')

  const record: DraftRecord = {
    id: makeId(),
    raw: original,
    name,
    relation,
    date: dateHit?.iso || '',
    eventType: evName || '其他',
    reason,
    amountCents,
    direction,
    note: '',
    issues: dedupe(issues),
    unparsed,
    sourceImage: opts.sourceImage,
    manual: {},
    auto: {
      name, relation, date: dateHit?.iso || '', eventType: evName || '其他',
      reason, amountCents, direction,
    },
    matchState: 'none',
    matchPersonId: null,
    valid: hasName,
    directionAssumed: dirHit.assumed,
  }
  return record
}

function dedupe(arr: string[]) {
  return Array.from(new Set(arr))
}

let seq = 0
function makeId() {
  seq += 1
  return `d${Date.now().toString(36)}${seq}`
}

/** 把一行拆成多条（同一行出现多个日期时） */
export function splitLine(line: string): string[] {
  const text = normalizeText(line)
  const dateRe = /(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?/g
  const idxs: number[] = []
  let m: RegExpExecArray | null
  while ((m = dateRe.exec(text))) idxs.push(m.index)
  if (idxs.length <= 1) return [line]
  const parts: string[] = []
  for (let i = 0; i < idxs.length; i++) {
    const start = i === 0 ? 0 : idxs[i]
    const end = i === idxs.length - 1 ? text.length : idxs[i + 1]
    parts.push(text.slice(start, end).trim())
  }
  return parts.filter(Boolean)
}

/** 解析整段文本 */
export function parseLedger(text: string, opts: ParseOptions = {}): DraftRecord[] {
  const out: DraftRecord[] = []
  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    if (!line.trim()) continue
    const chunks = splitLine(line)
    for (const chunk of chunks) {
      const rec = parseLine(chunk, opts)
      if (rec) out.push(rec)
    }
  }
  return out
}

/** 供默认日期使用 */
export const PARSER_TODAY = todayISO
