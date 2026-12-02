/** 图片处理：旋转、裁剪、灰度增强（全部本地完成） */

export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('图片加载失败'))
    img.src = src
  })
}

/** 旋转（90° 的倍数）并按裁剪框输出新图 */
export async function transformImage(
  src: string,
  opts: { rotate?: number; crop?: CropRect | null; maxSize?: number; enhance?: boolean } = {},
): Promise<string> {
  const img = await loadImage(src)
  const rotate = ((opts.rotate ?? 0) % 360 + 360) % 360
  const rad = (rotate * Math.PI) / 180
  const swap = rotate === 90 || rotate === 270
  const rotW = swap ? img.naturalHeight : img.naturalWidth
  const rotH = swap ? img.naturalWidth : img.naturalHeight

  const crop = opts.crop ?? { x: 0, y: 0, w: rotW, h: rotH }
  const cw = Math.max(1, Math.round(crop.w))
  const ch = Math.max(1, Math.round(crop.h))

  const maxSize = opts.maxSize ?? 1800
  const scale = Math.min(1, maxSize / Math.max(cw, ch))
  const outW = Math.max(1, Math.round(cw * scale))
  const outH = Math.max(1, Math.round(ch * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布')

  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(-crop.x, -crop.y)
  ctx.translate(rotW / 2, rotH / 2)
  ctx.rotate(rad)
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
  ctx.restore()

  if (opts.enhance) enhance(ctx, outW, outH)

  return canvas.toDataURL('image/jpeg', 0.9)
}

/** 灰度 + 对比度拉伸，提升 OCR 命中率 */
function enhance(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h)
  const px = data.data
  let min = 255
  let max = 0
  const gray = new Uint8ClampedArray(w * h)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0
    gray[j] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const range = Math.max(1, max - min)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = ((gray[j] - min) / range) * 255
    const boosted = Math.max(0, Math.min(255, (v - 128) * 1.35 + 128))
    px[i] = px[i + 1] = px[i + 2] = boosted
  }
  ctx.putImageData(data, 0, 0)
}
