import { useMemo, useState } from 'react'
import type { StoredEvent } from './types'
import { EventReport } from './components/EventReport'
import { formatEventDate } from './lib/analytics'
import type { BrunchRow } from './lib/brunch'
import { getActiveEventId, loadEvents, setActiveEventId } from './lib/store'
import seedBrunch from './data/brunch-sales-mix.json'

function readInitial() {
  if (typeof window === 'undefined') {
    return { events: [] as StoredEvent[], activeId: '' }
  }
  const loaded = loadEvents().sort((a, b) => a.date.localeCompare(b.date))
  const id = getActiveEventId(loaded)
  return { events: loaded, activeId: id || loaded[0]?.id || '' }
}

function App() {
  const initial = useMemo(() => readInitial(), [])
  const [events] = useState<StoredEvent[]>(initial.events)
  const [activeId, setActiveId] = useState(initial.activeId)
  const [notice, setNotice] = useState('')

  const active = useMemo(() => events.find((e) => e.id === activeId) ?? events[0], [events, activeId])

  function selectWeek(id: string) {
    setActiveEventId(id)
    setActiveId(id)
    setNotice('')
  }

  function goBy(delta: -1 | 1) {
    const idx = events.findIndex((e) => e.id === activeId)
    if (idx < 0) return
    const next = events[idx + delta]
    if (!next) return
    selectWeek(next.id)
  }

  if (!active) {
    return (
      <div className="app">
        <div className="atmosphere" aria-hidden="true" />
        <div className="shell loading">Loading weekly reports…</div>
      </div>
    )
  }

  const currentIndex = events.findIndex((e) => e.id === active.id)

  return (
    <div className="app">
      <div className="atmosphere" aria-hidden="true" />
      <header className="top shell">
        <div className="top-bar">
          <div className="pill">Weekly sales mix · sample weeks</div>
          <div className="top-actions no-print">
            {notice ? <div className="notice">{notice}</div> : null}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => window.print()}
              title="Open print dialog — choose Save as PDF"
            >
              Print / PDF
            </button>
          </div>
        </div>

        <section className="week-switcher panel" aria-label="Week selector">
          <div className="week-switcher-row no-print">
            <button className="btn btn-ghost btn-sm" onClick={() => goBy(-1)} disabled={currentIndex <= 0}>
              Previous week
            </button>
            <label className="week-select-wrap">
              <span>Week</span>
              <select value={active.id} onChange={(e) => selectWeek(e.target.value)}>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </label>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => goBy(1)}
              disabled={currentIndex >= events.length - 1}
            >
              Next week
            </button>
          </div>
          <p className="week-print-title">
            <strong>{active.name}</strong>
            <span> · {formatEventDate(active.date)}</span>
          </p>
        </section>
      </header>

      <main className="shell" id="report">
        <EventReport
          data={active.dataset}
          hourlySales={active.hourlySales}
          exampleCocktails={active.exampleCocktails ?? []}
          brunchRows={(active.brunchRows as BrunchRow[] | undefined) ?? (seedBrunch as BrunchRow[])}
          allWeeks={events}
          currentWeekId={active.id}
        />
        <footer className="footer">
          <div>{active.name} · {formatEventDate(active.date)}</div>
          <div>{active.dataset.totals.productCount} products · weekly library in this browser</div>
        </footer>
      </main>
    </div>
  )
}

export default App
