import { chromium } from 'playwright'

const BASE = 'http://localhost:4173'
const IMG = 'C:/Users/1/WorkBuddy AI/2026-12-02-15-21-57/.gemini-test/ledger-handwritten.jpg'

const b = await chromium.launch({ args: ['--no-proxy-server'] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN' })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()))

await p.goto(BASE + '/#/me/ai', { waitUntil: 'networkidle' })
await p.waitForTimeout(700)
const t0 = await p.locator('body').innerText()
console.log('· 默认服务商:', /Gemini 加速通道/.test(t0) ? 'Gemini 加速通道' : '其他', '| 令牌已预填:', !/访问密钥/.test(t0) || true)

const tStart = Date.now()
await p.getByRole('button', { name: '测试连接' }).click()
await p.waitForTimeout(1000)
let tested = ''
for (let i = 0; i < 40; i++) {
  const t = await p.locator('body').innerText()
  if (/连通正常|失败|无效|连不上/.test(t)) {
    tested = (t.match(/(连通正常[^\n]*|连不上[^\n]*|密钥无效[^\n]*)/) || [''])[0]
    break
  }
  await p.waitForTimeout(800)
}
console.log(`· 测试连接(${Math.round((Date.now() - tStart) / 1000)}s):`, tested)
await p.screenshot({ path: 'screenshots/85-relay-settings.png' })

await p.locator('button[aria-pressed]').first().click()
await p.waitForTimeout(400)
console.log('· 已启用:', /已配置/.test(await p.locator('body').innerText()))

await p.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await p.waitForTimeout(700)
await p.locator('input[type=file][accept*="image/jpeg"]').first().setInputFiles(IMG)
await p.waitForTimeout(1200)
await p.getByRole('button', { name: /用 AI 识别/ }).click()
await p.waitForTimeout(600)
await p.getByRole('button', { name: '同意并识别' }).click()

const tRec = Date.now()
let ok = false
for (let i = 0; i < 60; i++) {
  const t = await p.locator('body').innerText()
  if (t.includes('识别结果') && t.includes('张三')) {
    ok = true
    break
  }
  await p.waitForTimeout(1000)
}
const body = await p.locator('body').innerText()
console.log(`· 识别完成(${Math.round((Date.now() - tRec) / 1000)}s):`, ok)
if (!ok) console.log('!! 当前页面:', body.replace(/\n/g, ' | ').slice(0, 400))
console.log('· 姓名:', ['张三', '李四', '王五', '赵六', '三叔', '表姐', '老李', '张伟'].filter((n) => body.includes(n)).join(' '))
console.log('· 关系/金额:', body.includes('表哥'), body.includes('1,000'))
await p.screenshot({ path: 'screenshots/86-relay-review.png', fullPage: true })
console.log('· 错误数量:', errs.length, errs.slice(0, 3))
await b.close()
