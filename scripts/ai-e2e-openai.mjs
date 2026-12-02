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
await p.waitForTimeout(600)

/* 选「自定义 OpenAI 兼容接口」 */
await p.locator('select').first().selectOption('custom')
await p.waitForTimeout(300)
await p.getByPlaceholder('https://...').fill('http://127.0.0.1:18789/v1')
await p.getByPlaceholder('服务商控制台创建的 API Key').fill('TESTTOKEN')
await p.getByPlaceholder('模型 id，例如 glm-4v-flash').fill('gemini-3.5-flash-lite')
await p.locator('button[aria-pressed]').first().click()
await p.waitForTimeout(300)
await p.getByRole('button', { name: '测试连接' }).click()
await p.waitForTimeout(4000)
const t1 = await p.locator('body').innerText()
console.log('· 测试连接:', /连通正常/.test(t1) ? 'OK ' + (t1.match(/连通正常[^\n]*/) || [''])[0] : 'FAIL')
await p.screenshot({ path: 'screenshots/80-ai-openai-settings.png', fullPage: true })

await p.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await p.waitForTimeout(600)
await p.locator('input[type=file][accept*="image/jpeg"]').first().setInputFiles(IMG)
await p.waitForTimeout(1200)
const hasBtn = await p.getByRole('button', { name: /用 AI 识别/ }).isVisible().catch(() => false)
console.log('· AI 按钮:', hasBtn)
await p.getByRole('button', { name: /用 AI 识别/ }).click()
await p.waitForTimeout(500)
await p.getByRole('button', { name: '同意并识别' }).click()

let ok = false
for (let i = 0; i < 25; i++) {
  const t = await p.locator('body').innerText()
  if (t.includes('识别结果') && t.includes('张三')) {
    ok = true
    break
  }
  await p.waitForTimeout(800)
}
const body = await p.locator('body').innerText()
console.log('· 进入校对页:', ok)
console.log('· 姓名:', ['张三', '李四', '王五'].filter((n) => body.includes(n)).join(' '))
console.log('· 关系归一化 表哥:', body.includes('表哥'), '| 金额:', body.includes('1,000'))
await p.screenshot({ path: 'screenshots/81-ai-openai-review.png', fullPage: true })
console.log('· 错误数量:', errs.length, errs.slice(0, 3))
await b.close()
