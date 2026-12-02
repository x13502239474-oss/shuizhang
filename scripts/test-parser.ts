/* 解析器快速验证：node --experimental-strip-types scripts/test-parser.ts */
import { parseLedger, parseLine, normalizeText } from '../src/lib/ledgerParser.ts'
import { cnNumeralToNumber } from '../src/lib/money.ts'

const CASES = [
  '张三 表哥 2024年5月1日 儿子结婚 1000元',
  '李四 舅舅 2024年6月10日 女儿满月 500元',
  '王五 同事 2025年1月20日 父亲丧事 600元',
  '赵六 邻居 2025年8月15日 乔迁 300元',
  '三叔 婚 1000',
  '表姐 满月 500',
  '老王 乔迁 300',
  '收 张三 婚礼 800',
  '2023.12.8 陈总 生意伙伴 公司开业 2000',
  '刘阿姨 2024/3/5 住院探病 300',
  '周哥 生日 六百',
  '老李 儿子考上大学 1000',
  '黄叔 女儿出嫁 1200元 收',
]

let pass = 0
let fail = 0

for (const line of CASES) {
  const r = parseLine(line)
  const ok = !!r && !!r.name
  if (ok) pass++
  else fail++
  console.log(
    `${ok ? '✓' : '✗'} ${line}\n   → 姓名=${r?.name} 关系=${r?.relation} 日期=${r?.date} 事件=${r?.eventType} 事由=${r?.reason} 金额=${r?.amountCents} 方向=${r?.direction} 问题=${r?.issues.join('|')}`,
  )
}

console.log('\n--- 多行解析 ---')
const text = `张三 表哥 2024年5月1日 儿子结婚 1000元
李四 舅舅 2024年6月10日 女儿满月 500元
王五 同事 2025年1月20日 父亲丧事 600元
赵六 邻居 2025年8月15日 乔迁 300元`
const list = parseLedger(text)
console.log(`共 ${list.length} 条`)
for (const d of list) console.log(`  ${d.name} / ${d.date} / ${d.eventType} / ${d.reason} / ${d.amountCents}`)

console.log('\n--- 中文数字 ---')
for (const s of ['一千', '五百', '两千三', '壹仟', '一万']) {
  console.log(`  ${s} = ${cnNumeralToNumber(s)}`)
}

console.log('\n--- 归一化 ---')
console.log('  ', normalizeText('张 三　表哥，2024年5月1日　儿子结婚　1000元。'))

console.log('\n--- 边界 ---')
for (const s of ['2024年 人情账', '备注：以上为母亲代送', '合计 3200元']) {
  const r = parseLine(s)
  console.log(`  "${s}" → ${r ? `${r.name}/${r.eventType}/${r.amountCents}` : 'null'}`)
}

console.log(`\n通过 ${pass} / ${CASES.length}，失败 ${fail}`)
