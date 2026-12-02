import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ContactRecord, Direction, Person } from '../types'

export interface RecordSheetOpts {
  record?: ContactRecord | null
  personId?: string
  direction?: Direction
  onSaved?: (r: ContactRecord) => void
}

interface UIContextValue {
  recordSheet: RecordSheetOpts | null
  openRecord: (opts?: RecordSheetOpts) => void
  closeRecord: () => void
  personSheet: { person?: Person | null } | null
  openPerson: (person?: Person | null) => void
  closePerson: () => void
  toast: (msg: string) => void
}

const UIContext = createContext<UIContextValue | null>(null)

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [recordSheet, setRecordSheet] = useState<RecordSheetOpts | null>(null)
  const [personSheet, setPersonSheet] = useState<{ person?: Person | null } | null>(null)
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([])

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, msg }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400)
  }, [])

  const value = useMemo<UIContextValue>(
    () => ({
      recordSheet,
      openRecord: (opts = {}) => setRecordSheet(opts),
      closeRecord: () => setRecordSheet(null),
      personSheet,
      openPerson: (person = null) => setPersonSheet({ person }),
      closePerson: () => setPersonSheet(null),
      toast,
    }),
    [recordSheet, personSheet, toast],
  )

  return (
    <UIContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[92px] z-[70] flex flex-col items-center gap-2 px-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fade max-w-[320px] rounded-full border border-line bg-ink/90 px-4 py-2 text-[13px] text-paper-card shadow-lift"
          >
            {t.msg}
          </div>
        ))}
      </div>
    </UIContext.Provider>
  )
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI 必须在 UIProvider 内使用')
  return ctx
}
