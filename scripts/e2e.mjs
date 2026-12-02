/**
 * 端到端验证脚本（开发期使用，不参与构建）
 * node scripts/e2e.mjs
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.BASE || 'http://localhost:4173'
const shots = resolve(process.cwd(), 'screenshots')
mkdirSync(shots, { recursive: true })

const log = (...a) => console.log('·', ...a)
const shot = async (page, name) => {
  await page.screenshot({ path: resolve(shots, `${name}.png`), fullPage: false })
  log('截图', name)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await shot(page, '01-home-empty')

/* ---------- 1. 新增人物 ---------- */
log('新增人物')
await page.getByRole('button', { name: '新增第一个人物' }).click()
await page.waitForTimeout(400)
await page.getByPlaceholder('必填').fill('张三')
await page.getByPlaceholder('如：表哥').fill('表哥')
await page.getByRole('button', { name: '旁系亲属' }).click()
await page.getByRole('button', { name: '建立档案' }).click()
await page.waitForTimeout(500)
await shot(page, '02-after-person')

/* ---------- 2. 记一笔（送出） ---------- */
log('记一笔')
await page.getByRole('button', { name: '记一笔', exact: true }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: '选择人物' }).click()
await page.waitForTimeout(400)
await page.locator('.animate-sheet').getByRole('button', { name: /张三/ }).first().click()
await page.waitForTimeout(300)
await page.getByPlaceholder('当时发生了什么事').fill('张三儿子结婚')
await page.locator('input[type="number"]').first().fill('1000')
await page.getByRole('button', { name: '保存', exact: true }).click()
await page.waitForTimeout(600)
await shot(page, '03-after-record')

/* ---------- 3. 收到礼金 ---------- */
log('记录收礼')
await page.getByRole('button', { name: '记一笔', exact: true }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: '选择人物' }).click()
await page.waitForTimeout(400)
await page.locator('.animate-sheet').getByRole('button', { name: /张三/ }).first().click()
await page.getByRole('button', { name: '我收到' }).click()
await page.getByRole('button', { name: '乔迁' }).click()
await page.getByPlaceholder('当时发生了什么事').fill('张三新房乔迁')
await page.locator('input[type="number"]').first().fill('500')
await page.getByRole('button', { name: '保存', exact: true }).click()
await page.waitForTimeout(600)

/* ---------- 4. 人物详情 ---------- */
log('人物详情')
await page.getByRole('link', { name: '人物' }).click()
await page.waitForTimeout(400)
await shot(page, '04-people')
await page.getByRole('button', { name: /张三/ }).first().click()
await page.waitForTimeout(600)
await shot(page, '05-person-detail')
const bodyText = await page.locator('body').innerText()
log('详情含送出总额:', bodyText.includes('1,000'), '收到:', bodyText.includes('500'))

/* ---------- 5. 分析 tab ---------- */
await page.getByRole('button', { name: '往来分析' }).click()
await page.waitForTimeout(400)
await shot(page, '06-person-analysis')

/* ---------- 6. 手动导入 + 原文编辑 + 重新解析 ---------- */
log('手动导入流程')
await page.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByRole('button', { name: /手动批量录入/ }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: '填入示例' }).click()
await page.waitForTimeout(200)
await shot(page, '07-import-manual')
await page.getByRole('button', { name: '解析为往来记录' }).click()
await page.waitForTimeout(800)
await shot(page, '08-import-review')

const reviewText = await page.locator('body').innerText()
log('解析出 7 条:', reviewText.includes('识别结果 · 7 条'))

/* 修改原文金额后重新解析 */
const ta = page.locator('textarea').first()
const original = await ta.inputValue()
await ta.fill(original.replace('1000元', '1500元'))
await page.getByRole('button', { name: /重新解析人情账目/ }).click()
await page.waitForTimeout(800)
const after = await page.locator('body').innerText()
log('金额更新为 1500:', after.includes('1,500'))

/* 追加一行新记录后重新解析 */
await ta.fill(original.replace('1000元', '1500元') + '\n李四 舅舅 2024年6月10日 女儿满月 500元')
await page.getByRole('button', { name: /重新解析人情账目/ }).click()
await page.waitForTimeout(800)
const after2 = await page.locator('body').innerText()
log('新增一条（8 条）:', after2.includes('识别结果 · 8 条'), '含李四:', after2.includes('李四'))
await shot(page, '09-import-reparsed')

/* 展开一条记录编辑结构化字段 */
await page.locator('button:has-text("张三")').first().click()
await page.waitForTimeout(400)
await shot(page, '10-import-record-edit')

/* 下一步 → 确认导入 */
await page.getByRole('button', { name: /下一步：确认导入/ }).click()
await page.waitForTimeout(600)
await shot(page, '11-import-confirm')
await page.getByRole('button', { name: /确认导入/ }).click()
await page.waitForTimeout(1200)
await shot(page, '12-import-done')

/* ---------- 7. 导入历史 ---------- */
await page.goto(BASE + '/#/import/history', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await shot(page, '13-import-history')

/* ---------- 8. 往来页 ---------- */
await page.goto(BASE + '/#/records', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await shot(page, '14-records')

/* ---------- 9. 统计 ---------- */
await page.goto(BASE + '/#/stats', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await shot(page, '15-stats')

/* ---------- 10. 我的 / 备份 ---------- */
await page.goto(BASE + '/#/me', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await shot(page, '16-me')
await page.goto(BASE + '/#/me/backup', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await shot(page, '17-backup')

/* ---------- 11. 搜索 ---------- */
await page.goto(BASE + '/#/search', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.locator('input').first().fill('表哥')
await page.waitForTimeout(600)
await shot(page, '18-search')

/* ---------- 12. 数据核对 ---------- */
const dump = await page.evaluate(async () => {
  const open = indexedDB.open('shuizhang')
  const db = await new Promise((res, rej) => {
    open.onsuccess = () => res(open.result)
    open.onerror = () => rej(open.error)
  })
  const readAll = (store) =>
    new Promise((res) => {
      const tx = db.transaction(store, 'readonly')
      const req = tx.objectStore(store).getAll()
      req.onsuccess = () => res(req.result)
    })
  return {
    persons: (await readAll('persons')).map((p) => ({ name: p.name, kinship: p.kinship, cat: p.relationCategory })),
    records: (await readAll('records')).map((r) => ({
      name: r.personName, date: r.date, ev: r.eventType, amt: r.amountCents, dir: r.direction, batch: !!r.batchId,
    })),
    batches: (await readAll('batches')).length,
  }
})
log('DB persons:', JSON.stringify(dump.persons))
log('DB records:', dump.records.length, JSON.stringify(dump.records.slice(0, 4)))
log('DB batches:', dump.batches)

log('错误数量:', errors.length)
for (const e of errors.slice(0, 8)) console.log('  !', e)

await browser.close()
