/* ============================================================
 * 水账 · 数据模型
 * 设计原则：以人物为核心，事件为记录单位，礼金为往来数据
 * 金额统一使用「整数分」存储，避免浮点误差
 * ============================================================ */

export type Direction = 'out' | 'in'

export type Gender = 'male' | 'female' | ''

/** 关系类别 */
export const RELATION_CATEGORIES = [
  '直系亲属',
  '旁系亲属',
  '姻亲',
  '朋友',
  '同事',
  '邻居',
  '同学',
  '生意伙伴',
  '其他',
  '待分类',
] as const

/** 亲属关系称谓（可自定义，仅为预设提示） */
export const KINSHIP_OPTIONS = [
  '父亲', '母亲', '爷爷', '奶奶', '外公', '外婆',
  '兄弟', '姐妹', '哥哥', '姐姐', '弟弟', '妹妹',
  '伯父', '伯母', '叔叔', '婶婶', '姑姑', '姑父',
  '舅舅', '舅妈', '阿姨', '姨父',
  '表哥', '表姐', '表弟', '表妹',
  '堂哥', '堂姐', '堂弟', '堂妹',
  '岳父', '岳母', '公公', '婆婆', '连襟', '妯娌',
  '儿子', '女儿', '女婿', '儿媳', '侄子', '侄女', '外甥', '外甥女',
  '孙子', '孙女', '其他',
]

export interface Person {
  id: string
  name: string
  gender?: Gender
  phone?: string
  /** 具体亲属称谓，如「表哥」。手动设置，不做自动推断 */
  kinship?: string
  /** 关系类别，默认「待分类」 */
  relationCategory: string
  /** 主要家庭 / 家族分组 */
  familyGroupId?: string | null
  /** 其他关系标签，如「母亲娘家」「球友」 */
  tags?: string[]
  region?: string
  workplace?: string
  note?: string
  archived?: boolean
  createdAt: number
  /** 最后往来时间（毫秒时间戳），由记录自动维护 */
  lastContactAt?: number | null
}

export interface Family {
  id: string
  name: string
  note?: string
  createdAt: number
}

export interface ContactRecord {
  id: string
  personId: string
  /** 记录时的人物姓名快照，避免改名后历史失真 */
  personName: string
  /** 记录时的关系快照 */
  relationSnapshot?: string
  direction: Direction
  eventType: string
  /** yyyy-MM-dd */
  date: string
  reason?: string
  /** 金额（分），可为空 */
  amountCents?: number | null
  /** 礼物内容，无金额时使用 */
  giftText?: string
  note?: string
  /** 来源图片标识，便于追溯 */
  imageRef?: string
  batchId?: string | null
  createdAt: number
  updatedAt?: number
}

export interface EventType {
  id: string
  name: string
  builtin?: boolean
  order?: number
}

export type ReminderType = 'birthday' | 'anniversary' | 'other'

export interface Reminder {
  id: string
  personId: string
  type: ReminderType
  title?: string
  year?: number | null
  month: number
  day: number
  note?: string
  createdAt: number
}

export interface Setting {
  key: string
  value: unknown
}

export interface ImportBatchStats {
  newPersons: number
  matchedPersons: number
  pendingPersons: number
  total: number
  valid: number
  duplicates: number
  outCents: number
  inCents: number
}

export interface ImportBatch {
  id: string
  createdAt: number
  source: 'image' | 'excel' | 'csv' | 'manual'
  label?: string
  recordIds: string[]
  personIds: string[]
  stats: ImportBatchStats
}

/* ---------- 解析草稿（导入流程中的中间态） ---------- */

export type MatchState = 'matched' | 'ambiguous' | 'new' | 'none'

export type DraftField =
  | 'name' | 'relation' | 'date' | 'eventType' | 'reason'
  | 'amountCents' | 'direction' | 'note'

export interface FieldConflict {
  field: DraftField
  manualValue: string
  autoValue: string
}

export interface DraftRecord {
  id: string
  /** OCR 原文行 */
  raw: string
  name: string
  relation: string
  date: string
  eventType: string
  reason: string
  amountCents: number | null
  direction: Direction
  note: string
  /** 待确认问题标记 */
  issues: string[]
  /** 无法解析的剩余文字，必须保留 */
  unparsed: string
  /** 来源图片编号 */
  sourceImage?: string
  /** 人工修改过的字段 */
  manual: Partial<Record<DraftField, boolean>>
  /** 上一次自动解析结果，用于冲突比较 */
  auto: Partial<Record<DraftField, unknown>>
  /** 人物匹配 */
  matchState: MatchState
  matchPersonId?: string | null
  candidates?: { id: string; name: string; label: string }[]
  /** 疑似重复 */
  duplicateOf?: string | null
  duplicateReason?: string
  /** 用户选择跳过 */
  skip?: boolean
  /** 是否有效（有姓名或有金额等） */
  valid?: boolean
  /** 重新解析后与人工修改值冲突的字段 */
  conflicts?: FieldConflict[]
  /** 原文未标注送收方向，方向为默认值 */
  directionAssumed?: boolean
}
