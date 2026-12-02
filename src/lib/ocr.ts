/* ============================================================
 * 本地 OCR（tesseract.js + chi_sim）
 * - 引擎与语言包按需从 CDN 拉取，首次使用后由 Service Worker 缓存
 * - 识别过程完全在浏览器本地完成，图片不上传
 * - 离线且未缓存时给出明确提示，用户可改用「手动粘贴账本文字」
 * ============================================================ */

const TESSERACT_SCRIPT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
const WORKER_PATH = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js'
const CORE_PATH = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/'
const LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0'

type AnyTesseract = any

declare global {
  interface Window {
    Tesseract?: AnyTesseract
  }
}

let scriptPromise: Promise<AnyTesseract> | null = null

function loadScript(src: string): Promise<void> {
  return new Promise((res, rej) => {
    const el = document.createElement('script')
    el.src = src
    el.async = true
    el.onload = () => res()
    el.onerror = () => rej(new Error('OCR 引擎加载失败'))
    document.head.appendChild(el)
  })
}

export async function loadTesseract(): Promise<AnyTesseract> {
  if (window.Tesseract) return window.Tesseract
  if (!scriptPromise) {
    scriptPromise = loadScript(TESSERACT_SCRIPT).then(() => {
      if (!window.Tesseract) throw new Error('OCR 引擎不可用')
      return window.Tesseract
    })
  }
  return scriptPromise
}

export interface OcrProgress {
  status: string
  progress: number
}

export interface OcrResult {
  text: string
  confidence: number
}

let workerPromise: Promise<any> | null = null

export async function getWorker(onProgress?: (p: OcrProgress) => void): Promise<any> {
  if (workerPromise) return workerPromise
  workerPromise = (async () => {
    const Tesseract = await loadTesseract()
    const worker = await Tesseract.createWorker('chi_sim', 1, {
      workerPath: WORKER_PATH,
      corePath: CORE_PATH,
      langPath: LANG_PATH,
      logger: (m: any) => {
        if (onProgress && m) {
          onProgress({
            status: m.status === 'recognizing text' ? '正在识别文字' : String(m.status ?? ''),
            progress: typeof m.progress === 'number' ? m.progress : 0,
          })
        }
      },
    })
    try {
      await worker.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6',
      })
    } catch {
      /* 参数不被支持时忽略 */
    }
    return worker
  })()
  return workerPromise
}

/** 识别单张图片 */
export async function recognizeImage(
  dataUrl: string,
  onProgress?: (p: OcrProgress) => void,
): Promise<OcrResult> {
  const worker = await getWorker(onProgress)
  const { data } = await worker.recognize(dataUrl)
  return { text: cleanOcrText(String(data?.text ?? '')), confidence: Number(data?.confidence ?? 0) }
}

/** 批量识别，返回每张图片的文字 */
export async function recognizeMany(
  images: { id: string; dataUrl: string }[],
  onProgress?: (imageIndex: number, total: number, p: OcrProgress) => void,
): Promise<Record<string, OcrResult>> {
  const out: Record<string, OcrResult> = {}
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    out[img.id] = await recognizeImage(img.dataUrl, (p) => onProgress?.(i, images.length, p))
  }
  return out
}

export async function terminateWorker() {
  if (!workerPromise) return
  try {
    const w = await workerPromise
    await w.terminate()
  } catch {
    /* ignore */
  }
  workerPromise = null
}

/** OCR 文本清理：去掉纯噪声行、合并断行 */
export function cleanOcrText(raw: string): string {
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+$/g, '').replace(/^\s+/g, ''))
    .filter((l) => {
      const compact = l.replace(/\s/g, '')
      if (!compact) return false
      // 丢弃只有符号的行
      if (!/[\u4e00-\u9fa5a-zA-Z0-9]/.test(compact)) return false
      return true
    })
  return lines.join('\n')
}
