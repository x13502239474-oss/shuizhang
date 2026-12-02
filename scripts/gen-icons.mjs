import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const root = resolve(process.cwd())
const outDir = resolve(root, 'public/icons')
mkdirSync(outDir, { recursive: true })

/** 图形：两个人（关系）+ 账本横线（记录） */
function markSvg({ size = 512, bg = '#F7F4ED', inset = 0, rounded = true, stroke = '#3E5C4B', ink = '#242423' }) {
  const s = 64
  const scale = (size - inset * 2) / s
  const body = `
    <circle cx="25" cy="26" r="8.5" stroke="${stroke}" stroke-width="2.6" fill="none" />
    <circle cx="39" cy="26" r="8.5" stroke="${stroke}" stroke-width="2.6" fill="none" opacity="0.45" />
    <path d="M18 45h28" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
    <path d="M23 51h18" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" opacity="0.3" />
  `
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${rounded ? `<rect width="${size}" height="${size}" rx="${size * 0.22}" fill="${bg}"/>` : `<rect width="${size}" height="${size}" fill="${bg}"/>`}
    <g transform="translate(${inset} ${inset}) scale(${scale})">${body}</g>
  </svg>`
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#F7F4ED"/>
  <circle cx="25" cy="26" r="8.5" stroke="#3E5C4B" stroke-width="2.6" fill="none"/>
  <circle cx="39" cy="26" r="8.5" stroke="#3E5C4B" stroke-width="2.6" fill="none" opacity="0.45"/>
  <path d="M18 45h28" stroke="#242423" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>
  <path d="M23 51h18" stroke="#242423" stroke-width="2.4" stroke-linecap="round" opacity="0.3"/>
</svg>`
writeFileSync(resolve(root, 'public/favicon.svg'), favicon)

const jobs = [
  { file: 'icon-192.png', size: 192, opts: { size: 192 } },
  { file: 'icon-512.png', size: 512, opts: { size: 512 } },
  // maskable 需要安全区：图形缩到 60%，背景满铺
  { file: 'icon-maskable-512.png', size: 512, opts: { size: 512, inset: 154, rounded: false } },
  { file: 'apple-touch-icon.png', size: 180, opts: { size: 180, rounded: false } },
]

for (const job of jobs) {
  const svg = markSvg(job.opts)
  const target = job.file === 'apple-touch-icon.png' ? resolve(root, 'public/apple-touch-icon.png') : resolve(outDir, job.file)
  await sharp(Buffer.from(svg)).png().toFile(target)
  console.log('generated', target)
}

// 顺带生成 README 用的 logo
await sharp(Buffer.from(markSvg({ size: 256 }))).png().toFile(resolve(root, 'public/icons/logo-256.png'))
console.log('done')
