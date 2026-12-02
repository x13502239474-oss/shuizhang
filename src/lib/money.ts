/** 金额工具：内部统一整数「分」 */

export function yuanToCents(yuan: number | string): number | null {
  if (yuan === '' || yuan === null || yuan === undefined) return null
  const n = typeof yuan === 'string' ? Number(yuan.replace(/[,，\s¥￥]/g, '')) : yuan
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100)
}

export function centsToYuanNumber(cents: number | null | undefined): number {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return 0
  return cents / 100
}

/** 输入框用的值：1234.5 → "1234.5"；123400 → "1234" */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return ''
  const v = cents / 100
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function group(n: string) {
  return n.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** 展示金额（不带符号）：1234500 → "12,345"；有零头 → "12,345.5" */
export function formatAmount(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return '—'
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  const yuan = Math.floor(abs / 100)
  const fen = abs % 100
  if (fen === 0) return sign + group(String(yuan))
  const decimals = String(fen).padStart(2, '0').replace(/0$/, '')
  return `${sign}${group(String(yuan))}.${decimals}`
}

export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  return `¥${formatAmount(cents)}`
}

/** 中文数字金额转数字（支持 一千、五百、两千三、一千二、壹仟） */
const CN_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 贰: 2, 两: 2, 三: 3, 叁: 3,
  四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陆: 6, 七: 7, 柒: 7,
  八: 8, 捌: 8, 九: 9, 玖: 9,
}
const CN_UNITS: Record<string, number> = {
  十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000, 万: 10000, 萬: 10000,
}

export function cnNumeralToNumber(text: string): number | null {
  const s = text.trim()
  if (!s) return null
  let total = 0
  let section = 0
  let current = 0
  let lastUnit = 0
  let zeroAfterUnit = false
  let seen = false
  for (const ch of s) {
    if (ch === '零' || ch === '〇') {
      seen = true
      zeroAfterUnit = true
      current = 0
      continue
    }
    if (ch in CN_DIGITS) {
      current = CN_DIGITS[ch]
      seen = true
    } else if (ch in CN_UNITS) {
      const unit = CN_UNITS[ch]
      seen = true
      zeroAfterUnit = false
      if (unit === 10000) {
        section = (section + (current || 0)) * unit
        total += section
        section = 0
      } else {
        if (current === 0 && unit === 10) current = 1
        section += (current || 0) * unit
      }
      lastUnit = unit
      current = 0
    } else {
      return null
    }
  }
  if (!seen) return null
  // 口语省略：一千二 = 1200、两千三 = 2300（末尾数字按上一单位/10 计）
  if (current > 0 && lastUnit >= 100 && !zeroAfterUnit) {
    return total + section + current * (lastUnit / 10)
  }
  return total + section + current
}
