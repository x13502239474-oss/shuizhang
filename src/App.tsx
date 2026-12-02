import { Suspense, lazy, useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ensureSeed } from './db/db'
import { checkTodayReminders } from './lib/notify'
import { UIProvider } from './state/ui'
import { Layout } from './components/Layout'
import { RecordSheet } from './components/RecordSheet'
import { PersonSheet } from './components/PersonSheet'
import { HomePage } from './pages/Home'
import { PeoplePage } from './pages/People'
import { PersonDetailPage } from './pages/PersonDetail'
import { RecordsPage } from './pages/Records'
import { MinePage } from './pages/Mine'
import { EventTypesPage, FamiliesPage } from './pages/Manage'
import { RemindersPage } from './pages/Reminders'
import { BackupPage } from './pages/Backup'
import { PrivacyPage, AboutPage } from './pages/Info'
import { SearchPage } from './pages/Search'
import { AiSettingsPage } from './pages/AiSettings'

// 统计与导入依赖较重（recharts / xlsx），按需加载
const StatsPage = lazy(() => import('./pages/Stats').then((m) => ({ default: m.StatsPage })))
const ImportPage = lazy(() => import('./pages/Import').then((m) => ({ default: m.ImportPage })))
const ImportHistoryPage = lazy(() => import('./pages/ImportHistory').then((m) => ({ default: m.ImportHistoryPage })))

function Loading() {
  return (
    <div className="flex h-[50vh] items-center justify-center">
      <div className="text-[11px] tracking-[0.22em] text-ink-faint">载入中…</div>
    </div>
  )
}

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    ensureSeed()
      .catch(() => {})
      .finally(() => {
        setReady(true)
        checkTodayReminders().catch(() => {})
      })
  }, [])

  if (!ready) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="text-[12px] tracking-[0.2em] text-ink-faint">随账</div>
      </div>
    )
  }

  return (
    <UIProvider>
      <HashRouter>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/people" element={<PeoplePage />} />
              <Route path="/people/:id" element={<PersonDetailPage />} />
              <Route path="/records" element={<RecordsPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/me" element={<MinePage />} />
              <Route path="/me/events" element={<EventTypesPage />} />
              <Route path="/me/families" element={<FamiliesPage />} />
              <Route path="/me/reminders" element={<RemindersPage />} />
              <Route path="/me/ai" element={<AiSettingsPage />} />
              <Route path="/me/backup" element={<BackupPage />} />
              <Route path="/me/privacy" element={<PrivacyPage />} />
              <Route path="/me/about" element={<AboutPage />} />
              <Route path="/import" element={<ImportPage />} />
              <Route path="/import/history" element={<ImportHistoryPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
        <RecordSheet />
        <PersonSheet />
      </HashRouter>
    </UIProvider>
  )
}
