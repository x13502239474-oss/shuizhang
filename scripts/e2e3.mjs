/** 第三轮：剩余页面视觉检查（事件类型、家庭分组、提醒、隐私、关于、空状态） */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.BASE || 'http://localhost:4173'
const shots = resolve(process.cwd(), 'screenshots')
mkdirSync(shots, { recursive: true })
const log = (...a) => console.log('·', ...a)

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()))

// 先建一个人物
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.goto(BASE + '/#/people', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.getByRole('button', { name: '新增人物' }).first().click()
await page.waitForTimeout(400)
await page.getByPlaceholder('必填').fill('李建国')
await page.getByPlaceholder('如：表哥').fill('父亲')
await page.getByRole('button', { name: '建立档案' }).click()
await page.waitForTimeout(600)
await page.goto(BASE + '/#/me/reminders', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.locator('button.bg-moss').first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: '选择人物' }).click()
await page.waitForTimeout(400)
const sheet = page.locator('.animate-sheet')
await sheet.getByRole('button', { name: /李建国/ }).first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: '保存提醒' }).click()
await page.waitForTimeout(700)
await page.screenshot({ path: resolve(shots, '40-reminders.png') })
log('提醒页')

for (const [route, name] of [
  ['/me/events', '41-events'],
  ['/me/families', '42-families'],
  ['/me/privacy', '43-privacy'],
  ['/me/about', '44-about'],
  ['/me', '45-me'],
]) {
  await page.goto(BASE + '/#/me', { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.goto(BASE + '/#' + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.screenshot({ path: resolve(shots, name + '.png') })
  log(name)
}

// 首页在有数据时的样子
await page.goto(BASE + '/#/', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.screenshot({ path: resolve(shots, '46-home-filled.png') })
log('首页（有数据）')

log('错误数量:', errors.length)
for (const e of errors.slice(0, 6)) console.log('  !', e)
await browser.close()
