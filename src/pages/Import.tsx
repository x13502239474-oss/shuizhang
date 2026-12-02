import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertCircle, ArrowLeft, Camera, Check, ChevronDown, Copy, Crop, FileSpreadsheet,
  ImagePlus, Loader2, PenLine, Plus, RotateCw, Search, Sparkles, Trash2, Upload, X, ZoomIn,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import type { ContactRecord, DraftField, DraftRecord, Person } from '../types'
import { centsToInput, formatAmount, yuanToCents } from '../lib/money'
import { fmtDate } from '../lib/date'
import { parseLedger } from '../lib/ledgerParser'
import { mergeReparsed, acceptConflict, keepConflict } from '../lib/reparse'
import { detectDuplicates, matchPersons, personLabel } from '../lib/personMatch'
import { commitImport, undoBatch } from '../lib/dataOps'
import {
  buildDraftsFromTable, guessMapping, readTable, tableFromWorkbook,
  IMPORT_FIELDS, type ImportField, type TableData,
} from '../lib/importer'
import { recognizeImage } from '../lib/ocr'
import {
  aiReady, aiRecordsToDrafts, grantAiConsent, hasAiConsent, loadAiConfig,
  needsConsent, recognizeWithAI, type AiConfig,
} from '../lib/aiOcr'
import { transformImage } from '../lib/imageTools'
import { useUI } from '../state/ui'
import { Avatar, Chip, Confirm, Empty, MoneyText, Sheet } from '../components/ui'
import { ImageEditor } from '../components/ImageEditor'
import { cx, readFileAsDataURL, uid } from '../lib/utils'

type Step = 'source' | 'prepare' | 'review' | 'confirm' | 'done'

interface ImportImage {
  id: string
  dataUrl: string
  name: string
  text?: string
  done?: boolean
}

const SAMPLE = `张三 表哥 2024年5月1日 儿子结婚 1000元
李四 舅舅 2024年6月10日 女儿满月 500元
王五 同事 2025年1月20日 父亲丧事 600元
赵六 邻居 2025年8月15日 乔迁 300元
三叔 婚 1000
表姐 满月 500
老王 乔迁 300`

export function ImportPage() {
  const navigate = useNavigate()
  const { toast } = useUI()

  const [step, setStep] = useState<Step>('source')
  const [source, setSource] = useState<'image' | 'excel' | 'csv' | 'manual'>('image')
  const [images, setImages] = useState<ImportImage[]>([])
  const [rawText, setRawText] = useState('')
  const [drafts, setDrafts] = useState<DraftRecord[]>([])
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrMsg, setOcrMsg] = useState('')
  const [ocrPct, setOcrPct] = useState(0)
  const [table, setTable] = useState<TableData | null>(null)
  const [mapping, setMapping] = useState<ImportField[]>([])
  const [editingImage, setEditingImage] = useState<string | null>(null)
  const [viewer, setViewer] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showText, setShowText] = useState(true)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [pickQ, setPickQ] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{ batchId: string; records: number; persons: number } | null>(null)
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [aiCfg] = useState<AiConfig>(() => loadAiConfig())
  const [aiBusy, setAiBusy] = useState(false)
  const [aiMsg, setAiMsg] = useState('')
  const [aiConsentOpen, setAiConsentOpen] = useState(false)
  const [clearAsk, setClearAsk] = useState<null | 'result' | 'all'>(null)

  const cameraRef = useRef<HTMLInputElement>(null)
  const albumRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const persons = useLiveQuery(() => db.persons.toArray(), [], [] as Person[])
  const records = useLiveQuery(() => db.records.toArray(), [], [] as ContactRecord[])
  const eventTypes = useLiveQuery(() => db.eventTypes.orderBy('order').toArray(), [], [])
  const eventNames = useMemo(() => eventTypes.map((e) => e.name), [eventTypes])
  const imageTexts = useMemo(() => {
    const m: Record<string, string> = {}
    for (const i of images) if (i.text) m[i.id] = i.text
    return m
  }, [images])

  /* ---------- 图片 ---------- */

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    const next: ImportImage[] = []
    for (const f of Array.from(files)) {
      if (!/^image\//.test(f.type)) continue
      const dataUrl = await readFileAsDataURL(f)
      next.push({ id: uid(), dataUrl, name: f.name })
    }
    setImages((prev) => [...prev, ...next])
    setStep('prepare')
  }

  async function rotateImage(id: string) {
    const img = images.find((i) => i.id === id)
    if (!img) return
    const out = await transformImage(img.dataUrl, { rotate: 90, maxSize: 2200 })
    setImages((prev) => prev.map((i) => (i.id === id ? { ...i, dataUrl: out, text: undefined, done: false } : i)))
  }

  async function runOcr() {
    if (!images.length) return
    setOcrBusy(true)
    setOcrMsg('准备识别引擎')
    setOcrPct(0)
    const texts: Record<string, string> = {}
    try {
      for (let i = 0; i < images.length; i++) {
        const img = images[i]
        setOcrMsg(`正在识别第 ${i + 1} / ${images.length} 张`)
        const res = await recognizeImage(img.dataUrl, (p) => {
          setOcrMsg(`${i + 1}/${images.length} ${p.status || '识别中'}`)
          setOcrPct(Math.round(((i + p.progress) / images.length) * 100))
        })
        texts[img.id] = res.text
        setImages((prev) => prev.map((x) => (x.id === img.id ? { ...x, text: res.text, done: true } : x)))
      }
      const combined = images.map((i) => texts[i.id]).filter(Boolean).join('\n')
      if (!combined.trim()) {
        toast('没有识别到文字，请调整图片或改用手动录入')
        setOcrBusy(false)
        return
      }
      setRawText(combined)
      const parsed = assignImages(parseLedger(combined, { eventTypeNames: eventNames }), texts)
      setDrafts(detectDuplicates(matchPersons(parsed, persons), records))
      setStep('review')
    } catch (e) {
      toast('OCR 引擎加载失败，可能是离线或网络受限。可改用手动粘贴账本文字')
    } finally {
      setOcrBusy(false)
      setOcrPct(0)
    }
  }

  /* ---------- AI 识别（可选通道） ---------- */

  function startAi() {
    if (!aiReady(aiCfg)) {
      toast('请先在「我的 → AI 识别设置」里填好密钥')
      return
    }
    if (needsConsent(aiCfg) && !hasAiConsent()) {
      setAiConsentOpen(true)
      return
    }
    void runAi()
  }

  async function runAi() {
    if (!images.length) return
    setAiBusy(true)
    setAiMsg('正在上传图片…')
    try {
      const allDrafts: DraftRecord[] = []
      const texts: string[] = []
      for (let i = 0; i < images.length; i++) {
        const img = images[i]
        setAiMsg(`AI 识别第 ${i + 1} / ${images.length} 张`)
        const res = await recognizeWithAI(img.dataUrl, aiCfg, eventNames)
        texts.push(res.ocrText)
        setImages((prev) => prev.map((x) => (x.id === img.id ? { ...x, text: res.ocrText, done: true } : x)))
        allDrafts.push(
          ...aiRecordsToDrafts(res, {
            sourceImage: img.id,
            eventNames,
          }),
        )
      }
      if (!allDrafts.length) {
        toast('AI 没有解析出记录，可换模型重试或改用手动录入')
        setAiBusy(false)
        return
      }
      setRawText(texts.filter(Boolean).join('\n'))
      setDrafts(detectDuplicates(matchPersons(allDrafts, persons), records))
      setStep('review')
      toast(`AI 识别出 ${allDrafts.length} 条，请逐条核对`)
    } catch (e: any) {
      toast(e?.message ?? 'AI 识别失败')
    } finally {
      setAiBusy(false)
      setAiMsg('')
    }
  }

  /* ---------- 清空 ---------- */

  /** 只清识别结果：保留照片，回到上传步骤重新识别 */
  function clearResult() {
    setDrafts([])
    setRawText('')
    setImages((prev) => prev.map((i) => ({ ...i, text: undefined, done: false })))
    setStep(images.length ? 'prepare' : 'source')
    setClearAsk(null)
    toast('已清空识别结果')
  }

  /** 全部清空：照片、文件、原文、记录都清掉，回到选择来源 */
  function clearAll() {
    setImages([])
    setDrafts([])
    setRawText('')
    setTable(null)
    setMapping([])
    setStep('source')
    setClearAsk(null)
    toast('已清空本次导入')
  }

  /* ---------- 文本 → 记录 ---------- */

  const assignImages = useCallback((list: DraftRecord[], texts: Record<string, string>) => {
    if (!Object.keys(texts).length) return list
    return list.map((d) => {
      if (d.sourceImage) return d
      for (const [id, t] of Object.entries(texts)) {
        if (t.includes(d.raw)) return { ...d, sourceImage: id }
      }
      return d
    })
  }, [])

  function parseNow(text: string) {
    const parsed = parseLedger(text, { eventTypeNames: eventNames })
    return detectDuplicates(matchPersons(assignImages(parsed, imageTexts), persons), records)
  }

  function reparse() {
    const next = parseNow(rawText)
    const merged = mergeReparsed(drafts, next)
    setDrafts(detectDuplicates(matchPersons(merged, persons), records))
    const conflicts = merged.reduce((s, d) => s + (d.conflicts?.length ?? 0), 0)
    toast(conflicts ? `已重新解析，${conflicts} 处冲突待确认` : `已重新解析，共 ${merged.length} 条`)
  }

  function startManual() {
    setSource('manual')
    setStep('prepare')
  }

  function manualParse() {
    if (!rawText.trim()) {
      toast('请先粘贴或输入账本文字')
      return
    }
    setDrafts(parseNow(rawText))
    setStep('review')
  }

  /* ---------- Excel ---------- */

  async function loadFile(f: File) {
    try {
      const t = await readTable(f)
      setTable(t)
      setMapping(guessMapping(t.headers))
      setSource(/\.csv$/i.test(f.name) ? 'csv' : 'excel')
      setStep('prepare')
    } catch (e) {
      toast('文件解析失败，请确认格式')
    }
  }

  function buildFromTable() {
    if (!table) return
    if (!mapping.includes('name')) {
      toast('请指定「姓名」列')
      return
    }
    const built = buildDraftsFromTable(table, mapping, { eventTypeNames: eventNames })
    setDrafts(detectDuplicates(matchPersons(built, persons), records))
    setRawText('')
    setStep('review')
  }

  /* ---------- 记录编辑 ---------- */

  function updateDraft(id: string, field: DraftField, value: string) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d
        const next: DraftRecord = { ...d, manual: { ...d.manual, [field]: true } }
        if (field === 'amountCents') {
          next.amountCents = value.trim() === '' ? null : yuanToCents(value)
        } else {
          ;(next as any)[field] = value
        }
        if (field === 'direction') next.directionAssumed = false
        if (field === 'date' && value) {
          next.issues = next.issues.filter((s) => !s.startsWith('缺少日期'))
        }
        if (field === 'name') {
          const name = String(value).trim()
          const same = persons.filter((p) => p.name === name)
          next.matchState = same.length === 1 ? 'matched' : same.length > 1 ? 'ambiguous' : 'new'
          next.matchPersonId = same.length === 1 ? same[0].id : null
          next.candidates = same.map((p) => ({ id: p.id, name: p.name, label: personLabel(p) }))
        }
        next.conflicts = (d.conflicts ?? []).filter((c) => c.field !== field)
        return next
      }),
    )
  }

  function removeDraft(id: string) {
    setDrafts((prev) => prev.filter((d) => d.id !== id))
  }

  function copyDraft(id: string) {
    setDrafts((prev) => {
      const idx = prev.findIndex((d) => d.id === id)
      if (idx < 0) return prev
      const copy: DraftRecord = { ...prev[idx], id: uid(), manual: { ...prev[idx].manual } }
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]
    })
  }

  function linkPerson(draftId: string, personId: string) {
    const p = persons.find((x) => x.id === personId)
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === draftId
          ? {
              ...d,
              matchPersonId: personId,
              matchState: 'matched',
              candidates: p ? [{ id: p.id, name: p.name, label: personLabel(p) }] : d.candidates,
            }
          : d,
      ),
    )
    setPickerFor(null)
    setPickQ('')
  }

  /* ---------- 统计 ---------- */

  const stats = useMemo(() => {
    const active = drafts.filter((d) => !d.skip)
    const newNames = new Set(active.filter((d) => d.matchState === 'new' && d.name).map((d) => d.name))
    const matchedIds = new Set(active.filter((d) => d.matchPersonId).map((d) => d.matchPersonId!))
    const pending = new Set(active.filter((d) => d.matchState === 'ambiguous').map((d) => d.name))
    const valid = active.filter((d) => d.name && d.date)
    const missingDate = active.filter((d) => d.name && !d.date)
    return {
      total: drafts.length,
      valid: valid.length,
      newPersons: newNames.size,
      newNames: Array.from(newNames),
      matchedPersons: matchedIds.size,
      pending: Array.from(pending),
      duplicates: active.filter((d) => d.duplicateOf).length,
      dupIds: active.filter((d) => d.duplicateOf).map((d) => d.id),
      missingDate: missingDate.length,
      skipped: drafts.filter((d) => d.skip).length,
      outCents: valid.filter((d) => d.direction === 'out').reduce((s, d) => s + (d.amountCents ?? 0), 0),
      inCents: valid.filter((d) => d.direction === 'in').reduce((s, d) => s + (d.amountCents ?? 0), 0),
      conflicts: drafts.reduce((s, d) => s + (d.conflicts?.length ?? 0), 0),
      issues: drafts.filter(
        (d) => !d.skip && (d.issues.length > 0 || d.matchState === 'ambiguous' || (d.name && !d.date)),
      ).length,
    }
  }, [drafts])

  function bulkDate(iso: string) {
    setDrafts((prev) =>
      prev.map((d) => (d.name && !d.date ? { ...d, date: iso, issues: d.issues.filter((s) => !s.startsWith('缺少日期')) } : d)),
    )
    toast('已为缺少日期的记录统一设置日期')
  }

  function skipDuplicates() {
    setDrafts((prev) => prev.map((d) => (d.duplicateOf ? { ...d, skip: true } : d)))
    toast('已跳过疑似重复记录')
  }

  async function doImport() {
    setImporting(true)
    try {
      const res = await commitImport(drafts, {
        source: source === 'image' ? 'image' : source === 'manual' ? 'manual' : source,
        label: source === 'image' ? `${images.length} 张账本照片` : table ? table.sheetName : '手动录入',
      })
      setResult({ batchId: res.batchId, records: res.records, persons: res.createdPersons })
      setStep('done')
    } catch (e) {
      toast('导入失败，请重试')
    } finally {
      setImporting(false)
    }
  }

  /* ---------- 渲染 ---------- */

  const stepIndex = { source: 0, prepare: 1, review: 2, confirm: 3, done: 3 }[step]

  return (
    <div>
      <header
        className="sticky top-0 z-20 flex items-center gap-2 border-b border-line/70 bg-paper/92 px-3 py-2.5 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.625rem)' }}
      >
        <button
          onClick={() => {
            if (step === 'source') navigate(-1)
            else if (step === 'prepare') setStep('source')
            else if (step === 'review') setStep('prepare')
            else if (step === 'confirm') setStep('review')
            else navigate('/me')
          }}
          className="rounded-full p-1.5 text-ink-soft"
        >
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-medium text-ink">历史账本导入</div>
          <div className="text-[11px] text-ink-mute">
            {step === 'done' ? '完成' : ['选择来源', '上传内容', '原文校对', '确认导入'][Math.min(stepIndex, 3)]}
            {step !== 'done' && ` · 第 ${stepIndex + 1} 步 / 4`}
          </div>
        </div>
        {step === 'review' && (
          <div className="flex items-center gap-1">
            <button
              className="rounded-full px-2 py-1.5 text-[12px] text-ink-mute"
              onClick={() => setClearAsk('result')}
            >
              清空
            </button>
            <button className="btn-primary px-3 py-1.5 text-[12.5px]" onClick={() => setStep('confirm')}>
              下一步
            </button>
          </div>
        )}
        {step === 'prepare' && (images.length > 0 || table) && (
          <button
            className="rounded-full px-2 py-1.5 text-[12px] text-ink-mute"
            onClick={() => setClearAsk('all')}
          >
            清空
          </button>
        )}
      </header>

      {/* 步骤条 */}
      {step !== 'done' && (
        <div className="flex gap-1 px-4 pt-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cx('h-[3px] flex-1 rounded-full', i <= stepIndex ? 'bg-moss' : 'bg-line')} />
          ))}
        </div>
      )}

      {/* 1. 选择来源 */}
      {step === 'source' && (
        <div className="px-4 pt-5">
          <p className="mb-4 text-[12.5px] leading-relaxed text-ink-soft">
            把旧账本搬进手机。照片识别与文件解析都在本机完成，不上传任何服务器。
          </p>
          <div className="space-y-2">
            {[
              { k: 'image', icon: Camera, t: '拍照 / 相册', d: '拍下纸质账本，自动识别姓名、关系、日期与金额' },
              { k: 'excel', icon: FileSpreadsheet, t: 'Excel 文件', d: '支持 .xlsx / .xls，可自定义字段映射' },
              { k: 'csv', icon: Upload, t: 'CSV 文件', d: '兼容从微信、WPS 导出的表格' },
              { k: 'manual', icon: PenLine, t: '手动批量录入', d: '直接粘贴或输入账本文字，逐条校对' },
            ].map((o) => (
              <button
                key={o.k}
                className="flex w-full items-center gap-3 rounded-lg border border-line bg-paper-card px-4 py-3.5 text-left active:bg-paper-deep/50"
                onClick={() => {
                  if (o.k === 'image') {
                    setSource('image')
                    setStep('prepare')
                  } else if (o.k === 'manual') startManual()
                  else {
                    setSource(o.k as 'excel' | 'csv')
                    fileRef.current?.click()
                  }
                }}
              >
                <o.icon size={19} className="shrink-0 text-moss" />
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] text-ink">{o.t}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-ink-mute">{o.d}</div>
                </div>
                <ChevronDown size={16} className="-rotate-90 text-ink-faint" />
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-lg border border-line bg-paper-deep/40 px-4 py-3">
            <div className="text-[11.5px] font-medium text-ink-soft">传统账本通常很简略</div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">
              「三叔 婚 1000」「表姐 满月 500」这样缺少年份、方向不明的记录也能识别，
              系统会把不确定的信息标成待确认，不会擅自补全。
            </p>
          </div>
        </div>
      )}

      {/* 2. 准备内容 */}
      {step === 'prepare' && (
        <div className="px-4 pt-4">
          {(source === 'image' || images.length > 0) && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-[12px] font-medium tracking-[0.12em] text-ink-mute">账本照片 · {images.length} 张</div>
                <div className="flex gap-2">
                  <button
                    className="rounded-full p-1.5 text-ink-faint"
                    onClick={() => setClearAsk('all')}
                    aria-label="清空照片"
                  >
                    <Trash2 size={15} />
                  </button>
                  <button className="btn-ghost px-2.5 py-1.5 text-[12px]" onClick={() => cameraRef.current?.click()}>
                    <Camera size={14} /> 拍照
                  </button>
                  <button className="btn-ghost px-2.5 py-1.5 text-[12px]" onClick={() => albumRef.current?.click()}>
                    <ImagePlus size={14} /> 相册
                  </button>
                </div>
              </div>

              {images.length === 0 ? (
                <button
                  className="mt-3 flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong bg-paper-card/60 py-10"
                  onClick={() => albumRef.current?.click()}
                >
                  <ImagePlus size={26} className="text-ink-faint" />
                  <span className="text-[13px] text-ink-soft">添加账本照片</span>
                  <span className="text-[11px] text-ink-faint">支持 JPG / PNG / WEBP，可多张</span>
                </button>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {images.map((img, i) => (
                    <div key={img.id} className="overflow-hidden rounded-md border border-line bg-paper-card">
                      <div className="relative aspect-[3/4] bg-paper-sunk">
                        <img src={img.dataUrl} alt="" className="h-full w-full object-cover" />
                        <span className="absolute left-1 top-1 rounded-sm bg-ink/70 px-1 text-[9.5px] text-paper-card">图{i + 1}</span>
                        {img.done && (
                          <span className="absolute right-1 top-1 rounded-full bg-moss p-0.5 text-paper-card">
                            <Check size={10} />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-around border-t border-line py-1">
                        <button className="p-1 text-ink-mute" onClick={() => rotateImage(img.id)} aria-label="旋转">
                          <RotateCw size={13} />
                        </button>
                        <button className="p-1 text-ink-mute" onClick={() => setEditingImage(img.id)} aria-label="裁剪">
                          <Crop size={13} />
                        </button>
                        <button className="p-1 text-ink-mute" onClick={() => setViewer(img.dataUrl)} aria-label="查看">
                          <ZoomIn size={13} />
                        </button>
                        <button
                          className="p-1 text-clay"
                          onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                          aria-label="删除"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong text-ink-faint"
                    onClick={() => albumRef.current?.click()}
                  >
                    <Plus size={20} />
                    <span className="text-[10.5px]">继续添加</span>
                  </button>
                </div>
              )}

              {images.length > 0 && (
                <>
                  {aiReady(aiCfg) ? (
                    <>
                      <button className="btn-primary mt-4 w-full py-3" onClick={startAi} disabled={aiBusy || ocrBusy}>
                        {aiBusy ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
                        {aiBusy ? 'AI 识别中…' : `用 AI 识别 ${images.length} 张图片`}
                      </button>
                      {aiBusy && <div className="mt-2 text-center text-[11px] text-ink-mute">{aiMsg}</div>}
                      <p className="mt-2 px-1 text-[10.5px] leading-relaxed text-ink-faint">
                        手写、表格、模糊照片效果明显好于本地识别；图片经自建中转发给 {aiCfg.model}，仅用于本次识别。
                      </p>
                      <div className="mt-3 border-t border-line/70 pt-3">
                        <button
                          className="w-full py-2 text-center text-[11.5px] text-ink-mute underline decoration-line-strong underline-offset-2"
                          onClick={runOcr}
                          disabled={ocrBusy || aiBusy}
                        >
                          改用本地识别（不联网，手写体准确率低）
                        </button>
                        {ocrBusy && (
                          <div className="mt-2">
                            <div className="h-1 overflow-hidden rounded-full bg-line">
                              <div className="h-full bg-moss transition-all" style={{ width: `${ocrPct}%` }} />
                            </div>
                            <div className="mt-1 text-center text-[11px] text-ink-mute">{ocrMsg}</div>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <button className="btn-primary mt-4 w-full py-3" onClick={runOcr} disabled={ocrBusy}>
                        {ocrBusy ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}
                        {ocrBusy ? '识别中…' : `开始识别 ${images.length} 张图片`}
                      </button>
                      {ocrBusy && (
                        <div className="mt-2">
                          <div className="h-1 overflow-hidden rounded-full bg-line">
                            <div className="h-full bg-moss transition-all" style={{ width: `${ocrPct}%` }} />
                          </div>
                          <div className="mt-1 text-center text-[11px] text-ink-mute">{ocrMsg}</div>
                        </div>
                      )}
                      <p className="mt-2 px-1 text-[10.5px] leading-relaxed text-ink-faint">
                        首次识别需联网下载中文识别引擎（约 20MB），之后可离线使用。识别完成后可在校对页删除原图。
                      </p>
                      <button
                        className="mt-3 w-full border-t border-line/70 py-2.5 text-center text-[11.5px] text-ink-mute underline decoration-line-strong underline-offset-2"
                        onClick={() => navigate('/me/ai')}
                      >
                        开启 AI 视觉识别（国内直连，识别更准）
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}

          {source !== 'manual' && images.length === 0 && !table && (
            <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-paper-card/60 px-5 py-10 text-center">
              <FileSpreadsheet size={24} className="mx-auto text-ink-faint" />
              <p className="mt-2 text-[12.5px] text-ink-soft">还没有选择文件</p>
              <p className="mt-1 text-[11px] text-ink-mute">选择 Excel / CSV 文件，或改用拍照识别、手动录入。</p>
              <div className="mt-4 flex justify-center gap-2">
                <button className="btn-primary px-3 py-2 text-[13px]" onClick={() => fileRef.current?.click()}>
                  选择文件
                </button>
                <button className="btn-ghost px-3 py-2 text-[13px]" onClick={() => setStep('source')}>
                  返回
                </button>
              </div>
            </div>
          )}

          {source === 'manual' && images.length === 0 && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-[12px] font-medium tracking-[0.12em] text-ink-mute">粘贴账本文字</div>
                <button className="text-[11.5px] text-moss" onClick={() => setRawText(SAMPLE)}>
                  填入示例
                </button>
              </div>
              <textarea
                className="input mt-2 min-h-[220px] font-mono text-[13px] leading-relaxed"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'每行一条记录，例如：\n张三 表哥 2024年5月1日 儿子结婚 1000元\n三叔 婚 1000'}
              />
              <button className="btn-primary mt-3 w-full py-3" onClick={manualParse}>
                解析为往来记录
              </button>
              <p className="mt-2 px-1 text-[10.5px] leading-relaxed text-ink-faint">
                一行可以只写「称呼 + 事件 + 金额」，缺少年份或送收方向时会标记待确认。
              </p>
            </>
          )}

          {table && (
            <>
              <div className="mt-4 flex items-center justify-between">
                <div className="text-[12px] font-medium tracking-[0.12em] text-ink-mute">
                  表格 · {table.rows.length} 行
                </div>
                {table.sheetNames.length > 1 && (
                  <select
                    className="rounded-md border border-line bg-paper-card px-2 py-1 text-[12px]"
                    value={table.sheetName}
                    onChange={(e) => {
                      const t = tableFromWorkbook(table.workbook, e.target.value)
                      setTable(t)
                      setMapping(guessMapping(t.headers))
                    }}
                  >
                    {table.sheetNames.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="mt-2 rounded-lg border border-line bg-paper-card">
                <div className="border-b border-line px-3 py-2 text-[11.5px] text-ink-mute">字段映射</div>
                <div className="divide-y divide-line/70">
                  {table.headers.map((h, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                        {h || `第 ${i + 1} 列`}
                      </span>
                      <span className="text-ink-faint">→</span>
                      <select
                        className={cx(
                          'w-[110px] rounded-md border bg-paper-card px-1.5 py-1 text-[12px]',
                          mapping[i] === 'name' || mapping[i] === 'date' ? 'border-moss/50 text-moss-deep' : 'border-line text-ink-soft',
                        )}
                        value={mapping[i] ?? 'ignore'}
                        onChange={(e) =>
                          setMapping((prev) => prev.map((m, j) => (j === i ? (e.target.value as ImportField) : m)))
                        }
                      >
                        {IMPORT_FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-paper-card">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="border-b border-line bg-paper-deep/50">
                      {table.headers.map((h, i) => (
                        <th key={i} className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-ink-mute">
                          {h || `列${i + 1}`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.slice(0, 5).map((r, ri) => (
                      <tr key={ri} className="border-b border-line/60 last:border-0">
                        {table.headers.map((_, ci) => (
                          <td key={ci} className="whitespace-nowrap px-2 py-1.5 text-ink-soft">
                            {r[ci] instanceof Date ? fmtDate((r[ci] as Date).toISOString().slice(0, 10)) : String(r[ci] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button className="btn-primary mt-3 w-full py-3" onClick={buildFromTable}>
                生成 {table.rows.length} 条待校对记录
              </button>
            </>
          )}

        </div>
      )}

      {/* 3. 校对 */}
      {step === 'review' && (
        <div className="px-4 pt-3">
          {/* 图片对照 */}
          {images.length > 0 && (
            <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
              {images.map((img, i) => (
                <button key={img.id} onClick={() => setViewer(img.dataUrl)} className="relative shrink-0 overflow-hidden rounded-md border border-line">
                  <img src={img.dataUrl} alt="" className="h-[74px] w-[56px] object-cover" />
                  <span className="absolute bottom-0 inset-x-0 bg-ink/60 text-center text-[9px] text-paper-card">图{i + 1}</span>
                </button>
              ))}
            </div>
          )}

          {/* 原文编辑 */}
          {rawText !== '' && (
            <div className="rounded-lg border border-line bg-paper-card">
              <button className="flex w-full items-center gap-2 px-4 py-2.5" onClick={() => setShowText((v) => !v)}>
                <PenLine size={14} className="text-moss" />
                <span className="flex-1 text-left text-[12.5px] font-medium text-ink">识别原文（可直接编辑）</span>
                <span className="text-[11px] text-ink-mute">{rawText.split('\n').filter((l) => l.trim()).length} 行</span>
                <ChevronDown size={15} className={cx('text-ink-faint transition-transform', showText && 'rotate-180')} />
              </button>
              {showText && (
                <div className="border-t border-line px-3 pb-3 pt-2">
                  <p className="mb-2 text-[10.5px] leading-relaxed text-ink-mute">
                    改错字、补漏字、调顺序，或直接新增一行，然后点「重新解析」。你手动改过的结构化字段会被保留。
                  </p>
                  <textarea
                    className="input min-h-[180px] font-mono text-[12.5px] leading-[1.9]"
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    spellCheck={false}
                  />
                  <div className="mt-2 flex gap-2">
                    <button className="btn-primary flex-1 py-2 text-[13px]" onClick={reparse}>
                      <RotateCw size={14} /> 重新解析人情账目
                    </button>
                    <button
                      className="btn-ghost px-3 py-2 text-[13px]"
                      onClick={() => {
                        setRawText((t) => t + '\n')
                      }}
                    >
                      <Plus size={14} /> 加一行
                    </button>
                  </div>
                  {stats.conflicts > 0 && (
                    <div className="mt-3 rounded-md border border-clay/30 bg-clay-pale px-3 py-2">
                      <div className="text-[11.5px] font-medium text-clay">重新解析后有 {stats.conflicts} 处冲突</div>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-clay/80">
                        这些字段你手动改过，新解析结果不同。默认保留你改的值，可在下方记录里选择是否采用新值。
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 记录列表 */}
          <div className="mt-3 flex items-center justify-between px-1">
            <div className="text-[12px] font-medium tracking-[0.12em] text-ink-mute">
              识别结果 · {drafts.length} 条
            </div>
            <div className="text-[11px] text-ink-mute">
              待确认 {stats.issues} · 疑似重复 {stats.duplicates}
            </div>
          </div>

          {(stats.duplicates > 0 || stats.missingDate > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stats.duplicates > 0 && (
                <button className="chip border-clay/30 bg-clay-pale text-clay" onClick={skipDuplicates}>
                  跳过 {stats.duplicates} 条疑似重复
                </button>
              )}
              {stats.missingDate > 0 && (
                <span className="chip border-clay/30 bg-clay-pale text-clay">缺日期 {stats.missingDate} 条</span>
              )}
            </div>
          )}

          {drafts.length === 0 ? (
            <Empty title="没有解析出记录" desc="检查原文格式，或改用手动录入。" />
          ) : (
            <div className="mt-2 space-y-2">
              {drafts.map((d, i) => (
                <DraftCard
                  key={d.id}
                  draft={d}
                  index={i}
                  expanded={expanded === d.id}
                  imageIndex={images.findIndex((im) => im.id === d.sourceImage)}
                  eventNames={eventNames}
                  onToggle={() => setExpanded(expanded === d.id ? null : d.id)}
                  onUpdate={(f, v) => updateDraft(d.id, f, v)}
                  onDelete={() => removeDraft(d.id)}
                  onCopy={() => copyDraft(d.id)}
                  onSkip={() => setDrafts((prev) => prev.map((x) => (x.id === d.id ? { ...x, skip: !x.skip } : x)))}
                  onPickPerson={() => setPickerFor(d.id)}
                  onShowImage={(img) => setViewer(img)}
                  onAcceptConflict={(f) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? acceptConflict(x, f) : x)))}
                  onKeepConflict={(f) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? keepConflict(x, f) : x)))}
                />
              ))}
            </div>
          )}

          <div
            className="fixed inset-x-0 z-30 mx-auto w-full max-w-[560px] border-t border-line bg-paper/95 px-4 py-3 backdrop-blur-md"
            style={{ bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))' }}
          >
            <button className="btn-primary w-full py-3" onClick={() => setStep('confirm')}>
              下一步：确认导入（{stats.valid} 条）
            </button>
          </div>
          <div className="h-20" />
        </div>
      )}

      {/* 4. 确认 */}
      {step === 'confirm' && (
        <div className="px-4 pt-4">
          <div className="rounded-lg border border-line bg-paper-card">
            <div className="border-b border-line px-4 py-2.5 text-[12px] font-medium tracking-[0.12em] text-ink-mute">导入摘要</div>
            <div className="grid grid-cols-2 divide-x divide-y divide-line">
              {[
                { k: '新增人物', v: stats.newPersons },
                { k: '匹配到已有人员', v: stats.matchedPersons },
                { k: '待确认人物', v: stats.pending.length },
                { k: '识别记录总数', v: stats.total },
                { k: '有效记录', v: stats.valid },
                { k: '疑似重复', v: stats.duplicates },
              ].map((x) => (
                <div key={x.k} className="px-4 py-3">
                  <div className="text-[10.5px] text-ink-mute">{x.k}</div>
                  <div className="num mt-0.5 font-serif text-[18px] font-semibold text-ink">{x.v}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
              <div className="px-4 py-3">
                <div className="text-[10.5px] text-ink-mute">送出礼金合计</div>
                <div className="num mt-0.5 font-serif text-[17px] font-semibold text-moss-deep">¥{formatAmount(stats.outCents)}</div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[10.5px] text-ink-mute">收到礼金合计</div>
                <div className="num mt-0.5 font-serif text-[17px] font-semibold text-navy-deep">¥{formatAmount(stats.inCents)}</div>
              </div>
            </div>
          </div>

          {stats.newNames.length > 0 && (
            <div className="mt-3 rounded-lg border border-line bg-paper-card px-4 py-3">
              <div className="text-[11.5px] text-ink-mute">将新建 {stats.newNames.length} 位人物档案</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {stats.newNames.map((n) => (
                  <span key={n} className="chip">{n}</span>
                ))}
              </div>
            </div>
          )}

          {stats.missingDate > 0 && (
            <div className="mt-3 rounded-lg border border-clay/30 bg-clay-pale px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-clay">
                <AlertCircle size={13} /> {stats.missingDate} 条记录缺少日期，导入时会被跳过
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-clay/80">
                旧账本常只写「三叔 婚 1000」，没有年份。可以给这些记录统一补一个日期，或返回逐条填写。
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="date"
                  lang="zh-CN"
                  className="flex-1 rounded-md border border-clay/30 bg-paper-card px-2 py-1.5 text-[12px] text-ink"
                  onChange={(e) => e.target.value && bulkDate(e.target.value)}
                  defaultValue=""
                />
                <span className="text-[10.5px] text-clay/70">选择后立即应用</span>
              </div>
            </div>
          )}

          {stats.pending.length > 0 && (
            <div className="mt-3 rounded-lg border border-clay/30 bg-clay-pale px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-clay">
                <AlertCircle size={13} /> {stats.pending.length} 个同名人物未指定
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-clay/80">
                {stats.pending.join('、')}。为避免合并不同的人，这些记录本次不会导入，请返回校对页手动选择对应人物。
              </p>
            </div>
          )}

          {stats.skipped > 0 && (
            <div className="mt-3 rounded-lg border border-line bg-paper-card px-4 py-3 text-[11.5px] text-ink-mute">
              已跳过 {stats.skipped} 条记录（你标记为跳过）。
            </div>
          )}

          <div className="mt-4 rounded-lg border border-line bg-paper-deep/40 px-4 py-3 text-[10.5px] leading-relaxed text-ink-mute">
            确认后才会写入正式账本，并生成独立的导入批次，可在「我的 → 导入历史」中整批撤销。
          </div>

          <button className="btn-primary mt-4 w-full py-3.5" onClick={doImport} disabled={importing || stats.valid === 0}>
            {importing ? '正在写入…' : `确认导入 ${stats.valid} 条往来`}
          </button>
          <button className="btn-quiet mt-1 w-full py-2.5 text-[12.5px]" onClick={() => setStep('review')}>
            返回继续校对
          </button>
        </div>
      )}

      {/* 5. 完成 */}
      {step === 'done' && result && (
        <div className="px-4 pt-10">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-moss-pale text-moss">
              <Check size={28} />
            </div>
            <div className="display mt-4 text-[19px] font-semibold text-ink">导入完成</div>
            <p className="mt-1.5 text-[12.5px] text-ink-soft">
              写入 {result.records} 条往来记录，新建 {result.persons} 位人物档案。
            </p>
          </div>

          <div className="mt-6 space-y-2">
            <button className="btn-primary w-full py-3" onClick={() => navigate('/records')}>
              查看往来记录
            </button>
            <button
              className="btn-ghost w-full py-3"
              onClick={() => {
                setStep('source')
                setDrafts([])
                setRawText('')
                setImages([])
                setTable(null)
                setResult(null)
              }}
            >
              再导入一批
            </button>
            <button className="btn-quiet w-full py-2.5 text-[12.5px] text-clay" onClick={() => setConfirmUndo(true)}>
              撤销本次导入
            </button>
          </div>
          <p className="mt-4 text-center text-[10.5px] text-ink-faint">
            批次编号 {result.batchId.slice(0, 8)} · 可在导入历史中查看
          </p>
        </div>
      )}

      {/* 隐藏的文件输入：始终挂载，供各步骤触发 */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={albumRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) loadFile(f)
          e.target.value = ''
        }}
      />

      {/* 图片编辑器 */}
      {editingImage && (
        <ImageEditor
          src={images.find((i) => i.id === editingImage)?.dataUrl ?? ''}
          onCancel={() => setEditingImage(null)}
          onSave={(dataUrl) => {
            setImages((prev) => prev.map((i) => (i.id === editingImage ? { ...i, dataUrl, text: undefined, done: false } : i)))
            setEditingImage(null)
          }}
        />
      )}

      {/* 图片查看器 */}
      {viewer && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-ink/92 p-3" onClick={() => setViewer(null)}>
          <img src={viewer} alt="账本原图" className="max-h-full max-w-full object-contain" />
          <button className="absolute right-4 top-4 rounded-full bg-paper-card/15 p-2 text-paper-card">
            <X size={20} />
          </button>
        </div>
      )}

      {/* 选择人物 */}
      <Sheet open={!!pickerFor} onClose={() => setPickerFor(null)} title="选择对应人物" subtitle="同名多人时必须手动指定" full>
        <div className="relative mb-3">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-9" placeholder="搜索姓名" value={pickQ} onChange={(e) => setPickQ(e.target.value)} autoFocus />
        </div>
        <div className="divide-y divide-line/70">
          {persons
            .filter((p) => !p.archived && p.name.includes(pickQ.trim()))
            .map((p) => (
              <button
                key={p.id}
                className="flex w-full items-center gap-3 py-2.5 text-left"
                onClick={() => pickerFor && linkPerson(pickerFor, p.id)}
              >
                <Avatar name={p.name} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] text-ink">{p.name}</div>
                  <div className="text-[11px] text-ink-mute">{personLabel(p)}</div>
                </div>
              </button>
            ))}
        </div>
      </Sheet>

      <Confirm
        open={confirmUndo}
        title="撤销本次导入？"
        desc="只会删除这一批次新增的人物与记录，不会影响之前已有的数据。"
        danger
        confirmText="撤销"
        onCancel={() => setConfirmUndo(false)}
        onConfirm={async () => {
          if (!result) return
          await undoBatch(result.batchId)
          setConfirmUndo(false)
          toast('已撤销本次导入')
          navigate('/me')
        }}
      />

      <Confirm
        open={clearAsk === 'result'}
        title="清空识别结果？"
        desc="会清掉所有已解析的记录和原文，照片保留。清空后可以重新识别，也可以改用手动录入。"
        confirmText="清空"
        danger
        onCancel={() => setClearAsk(null)}
        onConfirm={clearResult}
      />

      <Confirm
        open={clearAsk === 'all'}
        title="清空本次导入？"
        desc="照片、表格、原文和已解析的记录都会被清掉，回到第一步重新开始。已经导入进账本的数据不受影响。"
        confirmText="全部清空"
        danger
        onCancel={() => setClearAsk(null)}
        onConfirm={clearAll}
      />

      <Confirm
        open={aiConsentOpen}
        title="图片将上传到模型服务商"
        desc={
          <span>
            接下来会把你选中的 {images.length} 张账本照片发送到{' '}
            <span className="text-ink">{aiCfg.model}</span> 进行识别，仅用于本次解析。
            这是你自愿开启的可选通道，随时可以在「我的 → AI 识别设置」里关闭。
            不放心的话，用上一步的本地识别即可，图片不会离开手机。
          </span>
        }
        confirmText="同意并识别"
        cancelText="用本地识别"
        onCancel={() => setAiConsentOpen(false)}
        onConfirm={() => {
          grantAiConsent()
          setAiConsentOpen(false)
          void runAi()
        }}
      />
    </div>
  )
}

/* ---------------- 单条草稿卡片 ---------------- */

function DraftCard({
  draft, index, expanded, imageIndex, eventNames, onToggle, onUpdate, onDelete, onCopy,
  onSkip, onPickPerson, onShowImage, onAcceptConflict, onKeepConflict,
}: {
  draft: DraftRecord
  index: number
  expanded: boolean
  imageIndex: number
  eventNames: string[]
  onToggle: () => void
  onUpdate: (f: DraftField, v: string) => void
  onDelete: () => void
  onCopy: () => void
  onSkip: () => void
  onPickPerson: () => void
  onShowImage: (src: string) => void
  onAcceptConflict: (f: DraftField) => void
  onKeepConflict: (f: DraftField) => void
}) {
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!expanded || imageIndex < 0) return
    // 通过自定义事件不方便，这里由父级在 onShowImage 前注入；简单处理：不预览缩略图
  }, [expanded, imageIndex])

  const matchBadge =
    draft.matchState === 'matched' ? (
      <span className="flex items-center gap-1 text-[10.5px] text-moss">
        <Check size={11} /> 已匹配
      </span>
    ) : draft.matchState === 'ambiguous' ? (
      <span className="flex items-center gap-1 text-[10.5px] text-clay">
        <AlertCircle size={11} /> 同名 {draft.candidates?.length ?? 0} 人
      </span>
    ) : draft.name ? (
      <span className="text-[10.5px] text-navy">未找到 · 将新建</span>
    ) : (
      <span className="text-[10.5px] text-clay">缺姓名</span>
    )

  return (
    <div className={cx('rounded-lg border bg-paper-card', draft.skip ? 'border-line/60 opacity-50' : 'border-line')}>
      <button className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left" onClick={onToggle}>
        <span className="num mt-0.5 w-4 shrink-0 text-[10.5px] text-ink-faint">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-[14px] font-medium text-ink">{draft.name || '（无姓名）'}</span>
            {draft.relation && <span className="text-[10.5px] text-ink-mute">{draft.relation}</span>}
            <span className="text-[10.5px] text-ink-mute">{draft.date || '无日期'}</span>
            {imageIndex >= 0 && (
              <span className="rounded-sm bg-paper-deep px-1 text-[9.5px] text-ink-mute">图{imageIndex + 1}</span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-ink-mute">
            <span className="rounded-sm bg-paper-deep px-1 text-[10px] text-ink-soft">{draft.eventType}</span>
            <span className="truncate">{draft.reason || '无事由'}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {matchBadge}
            {!draft.date && <span className="text-[10.5px] text-clay">缺日期</span>}
            {draft.directionAssumed && <span className="text-[10.5px] text-ink-faint">方向默认送出</span>}
            {draft.duplicateOf && <span className="text-[10.5px] text-clay">疑似重复</span>}
            {draft.conflicts && draft.conflicts.length > 0 && <span className="text-[10.5px] text-clay">冲突 {draft.conflicts.length}</span>}
            {draft.skip && <span className="text-[10.5px] text-ink-faint">已跳过</span>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <MoneyText cents={draft.amountCents} direction={draft.direction} size="sm" />
          <div className="text-[9.5px] text-ink-faint">{draft.direction === 'out' ? '送出' : '收到'}</div>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-line px-3 pb-3 pt-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] text-ink-mute">姓名</span>
              <input className="input py-1.5 text-[13px]" value={draft.name} onChange={(e) => onUpdate('name', e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-ink-mute">关系</span>
              <input className="input py-1.5 text-[13px]" value={draft.relation} onChange={(e) => onUpdate('relation', e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-ink-mute">日期{draft.date ? '' : '（待补）'}</span>
              <input
                type="date"
                lang="zh-CN"
                className={cx('input py-1.5 text-[13px]', !draft.date && 'border-clay/50 bg-clay-pale/40')}
                value={draft.date}
                onChange={(e) => onUpdate('date', e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-ink-mute">金额（元）</span>
              <input
                type="number"
                className="input num py-1.5 text-[13px]"
                value={centsToInput(draft.amountCents)}
                onChange={(e) => onUpdate('amountCents', e.target.value)}
              />
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-[10px] text-ink-mute">事件类型</span>
              <select className="input py-1.5 text-[13px]" value={draft.eventType} onChange={(e) => onUpdate('eventType', e.target.value)}>
                {Array.from(new Set([...eventNames, draft.eventType])).filter(Boolean).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-[10px] text-ink-mute">事由</span>
              <input className="input py-1.5 text-[13px]" value={draft.reason} onChange={(e) => onUpdate('reason', e.target.value)} />
            </label>
            <div className="col-span-2">
              <span className="mb-1 block text-[10px] text-ink-mute">送 / 收</span>
              <div className="flex gap-1.5">
                {[
                  { v: 'out', l: '我送出' },
                  { v: 'in', l: '我收到' },
                ].map((o) => (
                  <button
                    key={o.v}
                    className={cx('chip flex-1 justify-center', draft.direction === o.v && 'chip-on')}
                    onClick={() => onUpdate('direction', o.v)}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
            </div>
            <label className="col-span-2 block">
              <span className="mb-1 block text-[10px] text-ink-mute">备注</span>
              <input className="input py-1.5 text-[13px]" value={draft.note} onChange={(e) => onUpdate('note', e.target.value)} />
            </label>
          </div>

          {/* 人物匹配 */}
          <div className="mt-2.5 rounded-md bg-paper-deep/60 px-2.5 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] text-ink-mute">人物匹配</span>
              <button className="text-[11px] text-moss" onClick={onPickPerson}>
                选择已有
              </button>
            </div>
            <div className="mt-0.5 text-[11.5px] text-ink-soft">
              {draft.matchState === 'matched'
                ? `已匹配：${draft.candidates?.[0]?.name ?? draft.name}（${draft.candidates?.[0]?.label ?? draft.relation}）`
                : draft.matchState === 'ambiguous'
                  ? `同名 ${draft.candidates?.length ?? 0} 人，请手动指定`
                  : draft.name
                    ? '未找到对应人物，导入时将新建档案'
                    : '请先填写姓名'}
            </div>
          </div>

          {/* 冲突 */}
          {draft.conflicts?.map((c) => (
            <div key={c.field} className="mt-2 rounded-md border border-clay/30 bg-clay-pale px-2.5 py-2">
              <div className="text-[10.5px] text-clay">
                冲突 · {c.field}：人工「{c.manualValue}」/ 新解析「{c.autoValue}」
              </div>
              <div className="mt-1.5 flex gap-2">
                <button className="rounded-sm bg-paper-card px-2 py-1 text-[10.5px] text-ink-soft" onClick={() => onKeepConflict(c.field)}>
                  保留人工值
                </button>
                <button className="rounded-sm bg-clay px-2 py-1 text-[10.5px] text-paper-card" onClick={() => onAcceptConflict(c.field)}>
                  采用新解析
                </button>
              </div>
            </div>
          ))}

          {draft.issues.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {draft.issues.map((s) => (
                <li key={s} className="text-[10.5px] leading-relaxed text-clay/90">
                  · {s}
                </li>
              ))}
            </ul>
          )}

          {draft.unparsed && (
            <div className="mt-2 text-[10.5px] text-ink-faint">未识别文字：{draft.unparsed}</div>
          )}
          <div className="mt-1.5 text-[10.5px] text-ink-faint">原文：{draft.raw}</div>

          {draft.duplicateReason && (
            <div className="mt-2 rounded-md border border-clay/25 bg-clay-pale/60 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-clay">
              疑似重复：{draft.duplicateReason}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button className="chip" onClick={onSkip}>
              {draft.skip ? '取消跳过' : '跳过这条'}
            </button>
            <button className="chip" onClick={onCopy}>
              <Copy size={12} /> 复制
            </button>
            <button className="chip text-clay" onClick={onDelete}>
              <Trash2 size={12} /> 删除
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
