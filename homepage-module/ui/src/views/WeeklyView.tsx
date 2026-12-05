import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { EventReport } from '@weekly/components/EventReport'
import { formatCurrency, formatEventDate } from '@weekly/lib/analytics'
import { brunchAvgDrinksPerPerson, brunchPeopleBooked, type BrunchRow } from '@weekly/lib/brunch'
import { createEventFromUploads } from '@weekly/lib/createWeek'
import { parseBrunchFile } from '@weekly/lib/parseBrunch'
import { parseHourlyFile } from '@weekly/lib/parseHourly'
import { parseProductSalesFile } from '@weekly/lib/parseProductSales'
import type { Product, StoredEvent } from '@weekly/types'
import { deleteWeek, fetchWeeks, saveWeek, type WeekSummary } from '../api'

type Draft = {
  name: string
  date: string
  weather: string
  attendees: string
  productFile?: File
  hourlyFile?: File
  brunchFile?: File
  cocktailsFile?: File
}

const emptyDraft = (): Draft => ({
  name: '',
  date: '',
  weather: '',
  attendees: '',
})

export function WeeklyView() {
  const [weeks, setWeeks] = useState<StoredEvent[]>([])
  const [summaries, setSummaries] = useState<WeekSummary[]>([])
  const [activeId, setActiveId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDraft)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchWeeks()
      const sorted = [...data.items].sort((a, b) => a.date.localeCompare(b.date))
      setWeeks(sorted)
      setSummaries(data.weeks)
      setActiveId((prev) => {
        if (prev && sorted.some((w) => w.id === prev)) return prev
        return sorted[sorted.length - 1]?.id || ''
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load weeks')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const active = useMemo(() => weeks.find((w) => w.id === activeId) ?? weeks[0], [weeks, activeId])
  const currentIndex = active ? weeks.findIndex((w) => w.id === active.id) : -1

  function selectWeek(id: string) {
    setActiveId(id)
    setNotice('')
  }

  function goBy(delta: -1 | 1) {
    if (currentIndex < 0) return
    const next = weeks[currentIndex + delta]
    if (next) selectWeek(next.id)
  }

  async function onUpload(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!draft.productFile) {
      setError('Product sales export is required')
      return
    }
    setSaving(true)
    try {
      const dataset = await parseProductSalesFile(draft.productFile, {
        eventName: draft.name || undefined,
        eventDate: draft.date || undefined,
        weather: draft.weather || undefined,
      })
      const hourlySales = draft.hourlyFile ? await parseHourlyFile(draft.hourlyFile) : null
      let brunchRows: BrunchRow[] = []
      if (draft.brunchFile) brunchRows = await parseBrunchFile(draft.brunchFile)

      let exampleCocktails: Product[] = []
      if (draft.cocktailsFile) {
        const cocktailsDataset = await parseProductSalesFile(draft.cocktailsFile)
        exampleCocktails = cocktailsDataset.products.filter(
          (p) => /cocktail/i.test(p.category) || /cocktail/i.test(p.subCategory) || /buzzball/i.test(p.productName),
        )
        if (!exampleCocktails.length) exampleCocktails = cocktailsDataset.products
      }

      const name =
        draft.name.trim() ||
        dataset.event.eventName ||
        `Week · ${dataset.event.eventDate}`
      const date = draft.date.trim() || dataset.event.eventDate
      const attendees = draft.attendees.trim() ? Number(draft.attendees) : null

      const week = createEventFromUploads({
        name,
        date,
        weather: draft.weather,
        attendees,
        dataset,
        hourlySales,
        sourceFiles: {
          productSales: draft.productFile.name,
          hourly: draft.hourlyFile?.name,
          brunch: draft.brunchFile?.name,
          cocktails: draft.cocktailsFile?.name,
        },
      })

      week.exampleCocktails = exampleCocktails
      week.brunchRows = brunchRows
      if (brunchRows.length) {
        const people = brunchPeopleBooked(brunchRows)
        week.brunchMetrics = {
          peopleBooked: people,
          avgDrinksPerPerson: brunchAvgDrinksPerPerson(brunchRows),
          totalRevenue: 0,
        }
      }

      await saveWeek(week)
      setDraft(emptyDraft())
      setNotice(`Saved ${week.name}`)
      setActiveId(week.id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm('Delete this stored week?')) return
    setSaving(true)
    setError('')
    try {
      await deleteWeek(id)
      setNotice('Week deleted')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="shell loading">Loading weekly reports…</div>
  }

  return (
    <div className="view-weekly">
      <section className="panel upload-panel no-print" aria-label="Upload weekly exports">
        <div className="upload-head">
          <h2>Upload a week</h2>
          <p>
            Parse Excel/CSV exports in this browser, then save the organised week to the server so it
            loads on any signed-in device. Nothing is stored until you save.
          </p>
        </div>
        <form className="event-form" onSubmit={onUpload}>
          <div className="form-grid form-grid-attendees">
            <label>
              <span>Week name</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="e.g. Week ending 15 Nov"
              />
            </label>
            <label>
              <span>Week date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
              />
            </label>
            <label>
              <span>Weather (optional)</span>
              <input
                value={draft.weather}
                onChange={(e) => setDraft((d) => ({ ...d, weather: e.target.value }))}
              />
            </label>
            <label>
              <span>Attendees (optional)</span>
              <input
                type="number"
                min={0}
                value={draft.attendees}
                onChange={(e) => setDraft((d) => ({ ...d, attendees: e.target.value }))}
              />
            </label>
          </div>
          <div className="upload-grid">
            <label className="file-field">
              <span>Product sales (required)</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv"
                onChange={(e) => setDraft((d) => ({ ...d, productFile: e.target.files?.[0] }))}
              />
            </label>
            <label className="file-field">
              <span>Hourly sales</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.json,text/csv"
                onChange={(e) => setDraft((d) => ({ ...d, hourlyFile: e.target.files?.[0] }))}
              />
            </label>
            <label className="file-field">
              <span>Brunch export</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.json,text/csv"
                onChange={(e) => setDraft((d) => ({ ...d, brunchFile: e.target.files?.[0] }))}
              />
            </label>
            <label className="file-field">
              <span>Cocktails export</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv"
                onChange={(e) => setDraft((d) => ({ ...d, cocktailsFile: e.target.files?.[0] }))}
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Saving…' : 'Parse & save week'}
            </button>
          </div>
          {error ? <p className="form-error">{error}</p> : null}
          {notice ? <p className="notice">{notice}</p> : null}
        </form>
      </section>

      {summaries.length > 0 ? (
        <section className="panel week-library no-print" aria-label="Stored weeks">
          <div className="upload-head">
            <h2>Stored weeks</h2>
            <p>Remove a week if the wrong file was uploaded.</p>
          </div>
          <ul className="week-library-list">
            {summaries
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((w) => (
                <li key={w.id}>
                  <button type="button" className="link-btn" onClick={() => selectWeek(w.id)}>
                    {w.name}
                  </button>
                  <span>
                    {w.date}
                    {w.productCount != null ? ` · ${w.productCount} products` : ''}
                    {w.netValueOfSales != null ? ` · ${formatCurrency(w.netValueOfSales)}` : ''}
                  </span>
                  <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => void onDelete(w.id)}>
                    Delete
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      {!active ? (
        <section className="panel empty-state" role="status">
          <h2>Upload your sheets</h2>
          <p>
            No weeks are stored yet. Add a product sales export (and optional hourly, brunch, and
            cocktail files) above. The report stays empty until you save a week to the server.
          </p>
        </section>
      ) : (
        <>
          <section className="week-switcher panel" aria-label="Week selector">
            <div className="week-switcher-row no-print">
              <button className="btn btn-ghost btn-sm" onClick={() => goBy(-1)} disabled={currentIndex <= 0}>
                Previous week
              </button>
              <label className="week-select-wrap">
                <span>Week</span>
                <select value={active.id} onChange={(e) => selectWeek(e.target.value)}>
                  {weeks.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => goBy(1)}
                disabled={currentIndex >= weeks.length - 1}
              >
                Next week
              </button>
            </div>
            <p className="week-print-title">
              <strong>{active.name}</strong>
              <span> · {formatEventDate(active.date)}</span>
            </p>
          </section>

          <EventReport
            data={active.dataset}
            hourlySales={active.hourlySales}
            exampleCocktails={active.exampleCocktails ?? []}
            brunchRows={active.brunchRows ?? []}
            allWeeks={weeks}
            currentWeekId={active.id}
          />
        </>
      )}
    </div>
  )
}
