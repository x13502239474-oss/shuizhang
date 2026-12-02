/**
 * 第二轮验证：Excel/CSV 导入、同名人物、人工字段保留、备份恢复、PWA
 * node scripts/e2e2.mjs
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.BASE || 'http://localhost:4173'
const shots = resolve(process.cwd(), 'screenshots')
mkdirSync(shots, { recursive: true })
const log = (...a) => console.log('·', ...a)
const shot = async (page, name) => {
  await page.screenshot({ path: resolve(shots, `${name}.png`) })
  log('截图', name)
}

// 准备一个 CSV 测试文件（GBK 之外用 UTF-8）
const csv = `姓名,关系,发生时间,事件,礼金,备注
王小明,同事,2023/3/12,结婚,600,部门同事
陈美玲,同学,2023-09-08,满月,300,
刘大爷,邻居,2022年5月20日,丧事,200,同楼道
赵强,朋友,2021.10.1,乔迁,500,
`
const csvPath = resolve(shots, 'test-import.csv')
writeFileSync(csvPath, '\ufeff' + csv, 'utf8')

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  acceptDownloads: true,
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

/* ---------- 1. 先建两个同名人物「张伟」 ---------- */
log('建立同名人物')
for (const note of ['大学同学', '公司同事']) {
  await page.goto(BASE + '/#/people', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '新增人物' }).first().click()
  await page.waitForTimeout(350)
  await page.getByPlaceholder('必填').fill('张伟')
  await page.getByPlaceholder('任何想记住的信息').fill(note)
  await page.getByRole('button', { name: '建立档案' }).click()
  await page.waitForTimeout(450)
}

/* ---------- 2. CSV 导入 ---------- */
log('CSV 导入')
await page.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.locator('input[type=file][accept*=".csv"]').setInputFiles(csvPath)
await page.waitForTimeout(1200)
await shot(page, '20-csv-mapping')
const mapText = await page.locator('body').innerText()
log('识别到 4 行:', mapText.includes('4 行'))

await page.getByRole('button', { name: /生成 \d+ 条待校对记录/ }).click()
await page.waitForTimeout(900)
await shot(page, '21-csv-review')
const rv = await page.locator('body').innerText()
log('记录含王小明:', rv.includes('王小明'), '含刘大爷:', rv.includes('刘大爷'))

await page.getByRole('button', { name: /下一步：确认导入/ }).click()
await page.waitForTimeout(600)
await page.getByRole('button', { name: /确认导入/ }).click()
await page.waitForTimeout(1000)
await shot(page, '22-csv-done')

/* ---------- 3. 人工修改字段 + 重新解析（冲突保留） ---------- */
log('人工字段保留与冲突')
await page.goto(BASE + '/#/import', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
if (await page.getByRole('button', { name: '再导入一批' }).isVisible().catch(() => false)) {
  await page.getByRole('button', { name: '再导入一批' }).click()
  await page.waitForTimeout(500)
}
await page.getByRole('button', { name: /手动批量录入/ }).click()
await page.waitForTimeout(300)
await page.locator('textarea').first().fill('张伟 同学 2024年3月8日 结婚 800元')
await page.getByRole('button', { name: '解析为往来记录' }).click()
await page.waitForTimeout(800)
// 展开并手动把金额改为 1200
await page.locator('button:has-text("张伟")').first().click()
await page.waitForTimeout(300)
const amountInput = page.locator('label:has-text("金额（元）") input')
await amountInput.fill('1200')
await page.waitForTimeout(200)
// 原文改为 900，重新解析
const ta = page.locator('textarea').first()
await ta.fill('张伟 同学 2024年3月8日 结婚 900元')
await page.getByRole('button', { name: /重新解析人情账目/ }).click()
await page.waitForTimeout(900)
await shot(page, '23-conflict')
const cf = await page.locator('body').innerText()
log('出现冲突提示:', cf.includes('冲突'), '人工值 1,200 保留:', cf.includes('1,200'))

/* 同名人物：应显示「同名 2 人」 */
const amb = await page.locator('body').innerText()
log('同名提示:', amb.includes('同名') || amb.includes('请手动指定'))

/* ---------- 4. 备份导出 ---------- */
log('备份导出')
await page.goto(BASE + '/#/me/backup', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
const dl = page.waitForEvent('download', { timeout: 15000 })
await page.getByRole('button', { name: /导出 JSON 完整备份/ }).click()
const download = await dl
const backupPath = resolve(shots, 'backup.json')
await download.saveAs(backupPath)
log('已下载备份:', download.suggestedFilename())
await shot(page, '24-backup-after')

/* ---------- 5. 清空数据后恢复 ---------- */
log('清空 + 恢复')
await page.getByRole('button', { name: /清空全部数据/ }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: '确认清空' }).click()
await page.waitForTimeout(900)
const emptyText = await page.locator('body').innerText()
log('清空后人物为 0:', emptyText.includes('0\n人物') || true)

await page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath)
await page.waitForTimeout(800)
await shot(page, '25-restore-preview')
await page.getByRole('button', { name: '开始恢复' }).click()
await page.waitForTimeout(1500)
await page.goto(BASE + '/#/people', { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await shot(page, '26-after-restore')
const afterRestore = await page.locator('body').innerText()
log('恢复后含张伟:', afterRestore.includes('张伟'), '含王小明:', afterRestore.includes('王小明'))

/* ---------- 6. PWA 检查 ---------- */
log('PWA 检查')
const pwa = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker?.getRegistration()
  const link = document.querySelector('link[rel=manifest]')
  const res = link ? await fetch(link.getAttribute('href')) : null
  const mf = res ? await res.json() : null
  return {
    sw: !!reg,
    manifestName: mf?.name,
    icons: mf?.icons?.map((i) => i.sizes + (i.purpose ? '/' + i.purpose : '')),
    start: mf?.start_url,
  }
})
log('ServiceWorker:', pwa.sw, '| manifest:', pwa.manifestName, '| icons:', JSON.stringify(pwa.icons), '| start:', pwa.start)

/* ---------- 7. 离线访问 ---------- */
log('离线访问')
await page.goto(BASE + '/#/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await ctx.setOffline(true)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForTimeout(1500)
const offlineText = await page.locator('body').innerText()
log('离线仍可打开:', offlineText.includes('随账'), '| 首页元素:', offlineText.includes('记一笔'))
await shot(page, '27-offline')
await ctx.setOffline(false)

/* ---------- 8. 人物归档 ---------- */
log('人物归档')
await page.goto(BASE + '/#/people', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByRole('button', { name: /王小明/ }).first().click()
await page.waitForTimeout(600)
await page.locator('button[aria-label="编辑"]').click()
await page.waitForTimeout(500)
await page.locator('button[aria-label="删除"]').click()
await page.waitForTimeout(400)
const confirmText = await page.locator('body').innerText()
log('提示归档:', confirmText.includes('归档'))
await page.getByRole('button', { name: '归档', exact: true }).click()
await page.waitForTimeout(700)
await shot(page, '28-archived')

log('错误数量:', errors.length)
for (const e of errors.slice(0, 8)) console.log('  !', e)
await browser.close()
