import { chromium } from 'playwright'

const BASE = 'http://localhost:4173'
const IMG = 'C:/Users/1/WorkBuddy AI/2026-12-02-15-21-57/.gemini-test/ledger-handwritten.jpg'

const b = await chromium.launch({ args: ['--no-proxy-server'] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN' })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()))

/* 1. 配置 AI */
await p.goto(BASE + '/#/me/ai', { waitUntil: 'networkidle' })
await p.waitForTimeout(500)
await p.getByPlaceholder('https://generativelanguage.googleapis.com').fill('http://127.0.0.1:18788')
await p.getByPlaceholder('AIza... 或自建代理的访问令牌').fill('TESTTOKEN')
await p.waitForTimeout(300)
await p.getByRole('button', { name: '测试连接' }).click()
await p.waitForTimeout(6000)
const testTxt = await p.locator('body').innerText()
console.log('· 测试连接:', /连通正常/.test(testTxt) ? 'OK ' + (testTxt.match(/连通正常[^\n]*/) || [''])[0] : 'FAIL')
await p.screenshot({ path: 'screenshots/70-ai-settings.png' })

/* 2. 打开 AI 开关 */
const toggle = p.locator('button[aria-pressed]').first()
await p.evaluate(() => {
  const nodes = Array.from(document.querySelectorAll('button'))
  const t = nodes.find((n) => n.className.includes('rounded-full') && n.className.includes('transition'))
  t?.click()
})
await p.waitForTimeout(400)
const afterToggle = await p.locator('body').innerText()
console.log('· 已启用:', /已配置/.test(afterToggle))

/* 3. 导入页上传图片 */
await p.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await p.waitForTimeout(600)
const fileInput = p.locator('input[type=file][accept*="image/jpeg"]').first()
await fileInput.setInputFiles(IMG)
await p.waitForTimeout(1500)
const hasBtn = await p.getByRole('button', { name: /用 AI 识别/ }).isVisible().catch(() => false)
console.log('· AI 按钮出现:', hasBtn)
await p.screenshot({ path: 'screenshots/71-ai-prepare.png' })
if (!hasBtn) {
  console.log('!! 没有 AI 按钮，可能开关未生效')
  console.log(await p.locator('body').innerText())
  await b.close()
  process.exit(1)
}

/* 4. 点击识别 → 隐私确认 */
await p.getByRole('button', { name: /用 AI 识别/ }).click()
await p.waitForTimeout(600)
const consent = await p.getByText('图片将上传到模型服务商').isVisible().catch(() => false)
console.log('· 隐私确认弹窗:', consent)
await p.screenshot({ path: 'screenshots/72-ai-consent.png' })
await p.getByRole('button', { name: '同意并识别' }).click()

/* 5. 等待识别完成进入校对页 */
await p.waitForTimeout(2500)
let ok = false
for (let i = 0; i < 40; i++) {
  const t = await p.locator('body').innerText()
  if (t.includes('识别结果') && t.includes('张三')) {
    ok = true
    break
  }
  await p.waitForTimeout(1000)
}
const body = await p.locator('body').innerText()
console.log('· 进入校对页:', ok)
console.log('· 抓到姓名:', ['张三', '李四', '王五', '赵六', '三叔', '表姐', '老李', '张伟'].filter((n) => body.includes(n)).join(' '))
console.log('· 含金额 1000:', body.includes('1,000') || body.includes('1000'))
await p.screenshot({ path: 'screenshots/73-ai-review.png', fullPage: true })
console.log('· 错误数量:', errs.length, errs.slice(0, 4))
await b.close()
