import { X } from 'lucide-react'
import React, { useEffect } from 'react'
import { cx } from '../lib/utils'

/* ---------------- 底部弹层 ---------------- */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  full,
}: {
  open: boolean
  onClose: () => void
  title?: React.ReactNode
  subtitle?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  full?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="animate-fade absolute inset-0 bg-ink/25 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className={cx(
          'animate-sheet relative flex w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border-t border-line bg-paper shadow-lift',
          full ? 'h-[94vh]' : 'max-h-[92vh]',
        )}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              {title && <div className="display truncate text-[17px] font-semibold text-ink">{title}</div>}
              {subtitle && <div className="mt-0.5 text-[12px] text-ink-mute">{subtitle}</div>}
            </div>
            <button onClick={onClose} className="-mr-1 rounded-full p-1.5 text-ink-mute hover:bg-paper-deep" aria-label="关闭">
              <X size={18} />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="border-t border-line bg-paper px-5 py-3 pb-safe">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------------- 表单 ---------------- */
export function Field({
  label,
  hint,
  children,
  className,
}: {
  label?: string
  hint?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cx('mb-4', className)}>
      {label && <label className="field-label">{label}</label>}
      {children}
      {hint && <div className="mt-1.5 text-[11.5px] leading-relaxed text-ink-mute">{hint}</div>}
    </div>
  )
}

/* ---------------- 分段控件 ---------------- */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T
  options: { value: T; label: React.ReactNode; tone?: 'out' | 'in' }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div className="flex w-full rounded-md border border-line bg-paper-deep p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cx(
              'flex-1 rounded-[5px] text-center font-medium transition-all',
              size === 'sm' ? 'py-1.5 text-[12.5px]' : 'py-2 text-[14px]',
              on
                ? o.tone === 'out'
                  ? 'bg-paper-card text-moss-deep shadow-sm'
                  : o.tone === 'in'
                    ? 'bg-paper-card text-navy shadow-sm'
                    : 'bg-paper-card text-ink shadow-sm'
                : 'text-ink-mute',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- 标签 ---------------- */
export function Chip({
  active,
  children,
  onClick,
  className,
}: {
  active?: boolean
  children: React.ReactNode
  onClick?: () => void
  className?: string
}) {
  return (
    <button type="button" onClick={onClick} className={cx('chip', active && 'chip-on', className)}>
      {children}
    </button>
  )
}

/* ---------------- 头像 ---------------- */
const AVATAR_TONES = ['bg-moss-pale text-moss-deep', 'bg-navy-pale text-navy-deep', 'bg-clay-pale text-clay', 'bg-paper-sunk text-ink-soft']

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  let h = 0
  for (let i = 0; i < (name || '').length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  const tone = AVATAR_TONES[h % AVATAR_TONES.length]
  return (
    <div
      className={cx('flex shrink-0 items-center justify-center rounded-full font-serif', tone, className)}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {(name || '?').slice(0, 1)}
    </div>
  )
}

/* ---------------- 空状态 ---------------- */
export function Empty({ icon, title, desc, action }: { icon?: React.ReactNode; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 text-ink-faint">{icon}</div>}
      <div className="display text-[15px] text-ink-soft">{title}</div>
      {desc && <div className="mt-1.5 max-w-[260px] text-[12.5px] leading-relaxed text-ink-mute">{desc}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/* ---------------- 确认对话框 ---------------- */
export function Confirm({
  open,
  title,
  desc,
  confirmText = '确认',
  cancelText = '取消',
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  desc?: React.ReactNode
  confirmText?: string
  cancelText?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6">
      <div className="animate-fade absolute inset-0 bg-ink/30" onClick={onCancel} />
      <div className="animate-fade relative w-full max-w-[340px] rounded-xl border border-line bg-paper-card p-5 shadow-lift">
        <div className="display text-[16px] font-semibold text-ink">{title}</div>
        {desc && <div className="mt-2 text-[13px] leading-relaxed text-ink-soft">{desc}</div>}
        <div className="mt-5 flex gap-2">
          <button className="btn-ghost flex-1" onClick={onCancel}>
            {cancelText}
          </button>
          <button className={cx('flex-1', danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------------- 页面头部 ---------------- */
export function PageHeader({
  title,
  subtitle,
  left,
  right,
  sticky = true,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  left?: React.ReactNode
  right?: React.ReactNode
  sticky?: boolean
}) {
  return (
    <header
      className={cx(
        'z-20 flex items-center gap-3 border-b border-line/70 bg-paper/92 px-4 py-3 backdrop-blur-md',
        sticky && 'sticky top-0',
      )}
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
    >
      {left}
      <div className="min-w-0 flex-1">
        <h1 className="display truncate text-[18px] font-semibold leading-tight text-ink">{title}</h1>
        {subtitle && <div className="mt-0.5 truncate text-[11.5px] text-ink-mute">{subtitle}</div>}
      </div>
      {right}
    </header>
  )
}

/* ---------------- 金额展示 ---------------- */
export function MoneyText({
  cents,
  direction,
  size = 'md',
  showSign = true,
}: {
  cents: number | null | undefined
  direction?: 'out' | 'in'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  showSign?: boolean
}) {
  const sizes = { sm: 'text-[13px]', md: 'text-[15px]', lg: 'text-[20px]', xl: 'text-[30px]' }
  if (cents === null || cents === undefined) {
    return <span className="text-[13px] text-ink-faint">未记金额</span>
  }
  const yuan = cents / 100
  const text = yuan.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return (
    <span
      className={cx(
        'num font-serif font-semibold tracking-tight',
        sizes[size],
        direction === 'out' ? 'text-moss-deep' : direction === 'in' ? 'text-navy-deep' : 'text-ink',
      )}
    >
      {showSign && <span className="mr-0.5 text-[0.72em] opacity-70">{direction === 'in' ? '+' : direction === 'out' ? '−' : ''}</span>}
      <span className="text-[0.72em] opacity-70">¥</span>
      {text}
    </span>
  )
}

/* ---------------- 开关 ---------------- */
export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', on ? 'bg-moss' : 'bg-line-strong')}
      aria-pressed={on}
    >
      <span
        className={cx(
          'absolute top-0.5 h-5 w-5 rounded-full bg-paper-card shadow transition-transform',
          on ? 'translate-x-[22px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

/* ---------------- 列表行 ---------------- */
export function Row({
  left,
  title,
  desc,
  right,
  onClick,
  chevron,
}: {
  left?: React.ReactNode
  title: React.ReactNode
  desc?: React.ReactNode
  right?: React.ReactNode
  onClick?: () => void
  chevron?: boolean
}) {
  return (
    <div
      onClick={onClick}
      className={cx('flex items-center gap-3 px-4 py-3.5', onClick && 'cursor-pointer active:bg-paper-deep/60')}
    >
      {left}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] text-ink">{title}</div>
        {desc && <div className="mt-0.5 truncate text-[12px] text-ink-mute">{desc}</div>}
      </div>
      {right}
      {chevron && <span className="text-ink-faint">›</span>}
    </div>
  )
}
