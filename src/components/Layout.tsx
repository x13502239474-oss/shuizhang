import { BookUser, Home, NotebookText, UserRound } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { cx } from '../lib/utils'
import { useEffect } from 'react'

const TABS = [
  { to: '/', label: '首页', icon: Home },
  { to: '/people', label: '人物', icon: UserRound },
  { to: '/records', label: '往来', icon: NotebookText },
  { to: '/me', label: '我的', icon: BookUser },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center">
      <div
        className="w-full max-w-[560px] border-t border-line/80 bg-paper/95 backdrop-blur-lg"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-4">
          {TABS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex flex-col items-center gap-1 py-2.5 transition-colors',
                  isActive ? 'text-moss-deep' : 'text-ink-mute',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cx('h-[3px] w-[3px] rounded-full transition-colors', isActive ? 'bg-moss' : 'bg-transparent')} />
                  <Icon size={20} strokeWidth={isActive ? 2.1 : 1.7} />
                  <span className={cx('text-[10.5px]', isActive ? 'font-medium' : '')}>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="app-shell pb-[96px]">
      <Outlet />
      <BottomNav />
    </div>
  )
}
