import { chromium } from 'playwright'
const BASE = process.env.BASE || 'http://127.0.0.1:4180/shuizhang/'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
const p = await ctx.newPage()
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)
// 预热：访问几个路由让 SW 完成安装
await p.goto(BASE + '#/people', { waitUntil: 'networkidle' })
await p.waitForTimeout(800)
await p.goto(BASE + '#/me/backup', { waitUntil: 'networkidle' })
await p.waitForTimeout(800)
const reg = await p.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration()
  return { active: !!r?.active, scope: r?.scope, state: r?.active?.state }
})
console.log('SW:', JSON.stringify(reg))
await ctx.setOffline(true)
await p.goto(BASE + '#/me/about', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(1500)
const t = await p.locator('body').innerText()
console.log('离线可打开关于页:', t.includes('水账'), '| 内容:', t.includes('人情往来'))
await p.screenshot({ path: 'screenshots/31-offline-subpath.png' })
await ctx.setOffline(false)
await b.close()
