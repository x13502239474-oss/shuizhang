import { Crop, RotateCw, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { transformImage, type CropRect } from '../lib/imageTools'

interface Norm {
  x: number
  y: number
  w: number
  h: number
}

const FULL: Norm = { x: 0.02, y: 0.02, w: 0.96, h: 0.96 }

/** 图片裁剪 / 旋转编辑器（全部本地 canvas 处理） */
export function ImageEditor({
  src,
  onCancel,
  onSave,
}: {
  src: string
  onCancel: () => void
  onSave: (dataUrl: string) => void
}) {
  const [working, setWorking] = useState(src)
  const [crop, setCrop] = useState<Norm>(FULL)
  const [busy, setBusy] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<{ mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'; startX: number; startY: number; orig: Norm } | null>(null)

  useEffect(() => {
    setCrop(FULL)
  }, [working])

  const onPointerDown = (e: React.PointerEvent, mode: 'move' | 'nw' | 'ne' | 'sw' | 'se') => {
    e.stopPropagation()
    e.preventDefault()
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, orig: crop }
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = dragRef.current
    const img = imgRef.current
    if (!d || !img) return
    const rect = img.getBoundingClientRect()
    const dx = (e.clientX - d.startX) / rect.width
    const dy = (e.clientY - d.startY) / rect.height
    const o = d.orig
    const min = 0.06
    let next: Norm = { ...o }
    if (d.mode === 'move') {
      next.x = Math.min(Math.max(0, o.x + dx), 1 - o.w)
      next.y = Math.min(Math.max(0, o.y + dy), 1 - o.h)
    } else {
      let x1 = o.x
      let y1 = o.y
      let x2 = o.x + o.w
      let y2 = o.y + o.h
      if (d.mode.includes('w')) x1 = Math.min(Math.max(0, o.x + dx), x2 - min)
      if (d.mode.includes('e')) x2 = Math.max(Math.min(1, o.x + o.w + dx), x1 + min)
      if (d.mode.includes('n')) y1 = Math.min(Math.max(0, o.y + dy), y2 - min)
      if (d.mode.includes('s')) y2 = Math.max(Math.min(1, o.y + o.h + dy), y1 + min)
      next = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
    }
    setCrop(next)
  }, [])

  const endDrag = () => {
    dragRef.current = null
  }

  async function rotate() {
    setBusy(true)
    try {
      setWorking(await transformImage(working, { rotate: 90, maxSize: 2200 }))
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    try {
      const img = imgRef.current
      const rect: CropRect | null =
        img && (crop.x > 0.021 || crop.y > 0.021 || crop.w < 0.958 || crop.h < 0.958)
          ? {
              x: crop.x * img.naturalWidth,
              y: crop.y * img.naturalHeight,
              w: crop.w * img.naturalWidth,
              h: crop.h * img.naturalHeight,
            }
          : null
      const out = await transformImage(working, { crop: rect, maxSize: 2000 })
      onSave(out)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-ink/92">
      <div className="flex items-center justify-between px-4 py-3 text-paper-card">
        <button onClick={onCancel} className="p-1.5">
          <X size={20} />
        </button>
        <div className="text-[13px] tracking-wide">调整图片</div>
        <button onClick={rotate} className="flex items-center gap-1 p-1.5 text-[12.5px]">
          <RotateCw size={17} /> 旋转
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-hidden px-3">
        <div className="relative inline-block max-h-full">
          <img ref={imgRef} src={working} alt="待识别账本" className="max-h-[62vh] max-w-full select-none object-contain" draggable={false} />
          <div
            className="absolute cursor-move border border-paper-card/90 shadow-[0_0_0_9999px_rgba(20,20,18,0.55)]"
            style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
            onPointerDown={(e) => onPointerDown(e, 'move')}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
              <div
                key={h}
                onPointerDown={(e) => onPointerDown(e, h)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                className="absolute h-5 w-5 rounded-sm border-2 border-paper-card bg-paper-card/30"
                style={{
                  left: h.includes('w') ? -10 : undefined,
                  right: h.includes('e') ? -10 : undefined,
                  top: h.includes('n') ? -10 : undefined,
                  bottom: h.includes('s') ? -10 : undefined,
                  cursor: `${h}-resize`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-6 pt-4">
        <p className="mb-3 text-center text-[11.5px] text-paper-card/70">拖动方框选择要识别的账本区域，只保留文字部分可提高准确率</p>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1 border-transparent bg-paper-card/10 text-paper-card" onClick={() => setCrop(FULL)}>
            <Crop size={16} /> 全图
          </button>
          <button className="btn-primary flex-1" onClick={save} disabled={busy}>
            {busy ? '处理中…' : '完成'}
          </button>
        </div>
      </div>
    </div>
  )
}
