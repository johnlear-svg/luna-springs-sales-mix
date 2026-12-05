import { useMemo, useState } from 'react'
import { WeeklyView } from './views/WeeklyView'
import { YearView } from './views/YearView'

type Tab = 'weekly' | 'year'

function initialTab(): Tab {
  if (typeof window === 'undefined') return 'weekly'
  const hash = window.location.hash.replace(/^#/, '')
  if (hash === 'year' || hash.startsWith('year')) return 'year'
  return 'weekly'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(() => initialTab())

  const title = useMemo(
    () => (tab === 'weekly' ? 'Weekly sales mix' : 'Year comparison · Feb–Nov'),
    [tab],
  )

  function selectTab(next: Tab) {
    setTab(next)
    window.location.hash = next === 'year' ? 'year' : 'weekly'
  }

  return (
    <div className="app">
      <div className="atmosphere" aria-hidden="true" />
      <header className="top shell module-chrome">
        <div className="top-bar">
          <div className="chrome-left">
            <a className="back-home" href="/">
              ← Home
            </a>
            <div className="pill">{title}</div>
          </div>
          <div className="top-actions no-print">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => window.print()}
              title="Open print dialog — choose Save as PDF"
            >
              Print / PDF
            </button>
            <form method="post" action="/logout" className="logout-form">
              <button type="submit" className="btn btn-ghost btn-sm">
                Log out
              </button>
            </form>
          </div>
        </div>
        <nav className="module-tabs no-print" aria-label="Report views">
          <button
            type="button"
            className={tab === 'weekly' ? 'tab active' : 'tab'}
            onClick={() => selectTab('weekly')}
          >
            Weekly report
          </button>
          <button
            type="button"
            className={tab === 'year' ? 'tab active' : 'tab'}
            onClick={() => selectTab('year')}
          >
            Year comparison
          </button>
        </nav>
      </header>
      <main className="shell" id="report">
        {tab === 'weekly' ? <WeeklyView /> : <YearView />}
      </main>
    </div>
  )
}
