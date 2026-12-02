/** 随账 Logo：两个人（关系）+ 账本横线（记录） */
export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-label="随账">
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14" fill="#F7F4ED" stroke="#E4DFD2" strokeWidth="1.5" />
      <circle cx="25" cy="26" r="8.5" stroke="#3E5C4B" strokeWidth="2.2" />
      <circle cx="39" cy="26" r="8.5" stroke="#3E5C4B" strokeWidth="2.2" opacity="0.55" />
      <path d="M32 18.2v15.6" stroke="#3E5C4B" strokeWidth="1.6" strokeLinecap="round" opacity="0.35" />
      <path d="M18 45h28" stroke="#242423" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
      <path d="M23 51h18" stroke="#242423" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
    </svg>
  )
}

/** 纯图形版（用于 PWA 图标，无底色描边） */
export function LogoMark({ size = 64, bg = '#F7F4ED' }: { size?: number; bg?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <rect width="64" height="64" rx="14" fill={bg} />
      <circle cx="25" cy="26" r="8.5" stroke="#3E5C4B" strokeWidth="2.4" />
      <circle cx="39" cy="26" r="8.5" stroke="#3E5C4B" strokeWidth="2.4" opacity="0.5" />
      <path d="M18 45h28" stroke="#242423" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
      <path d="M23 51h18" stroke="#242423" strokeWidth="2.2" strokeLinecap="round" opacity="0.3" />
    </svg>
  )
}
