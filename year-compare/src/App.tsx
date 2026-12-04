import { useMemo, useState } from 'react'
import { YearReport } from './components/YearReport'
import { formatCurrency } from './lib/analytics'
import { applyCategoryOverrides } from './lib/overrides'
import { parseProductMixCsv } from './lib/productMix'
import { makeSampleDataset } from './lib/sample'
import { YEARS, clearStore, loadStore, saveStore, type Year, type YearStore } from './lib/storage'
import { computeMetrics, type YearMetrics } from './lib/yearMetrics'

function App() {
  const [store, setStore] = useState<YearStore>(() => loadStore())
  const [errors, setErrors] = useState<Partial<Record<Year, string>>>({})
  const [notice, setNotice] = useState('')

  const sampleYears = YEARS.filter((y) => !store.years[y])

  const metrics = useMemo(() => {
    const out = {} as Record<Year, YearMetrics>
    for (const y of YEARS) out[y] = computeMetrics(applyCategoryOverrides(store.years[y]?.dataset ?? makeSampleDataset(y)))
    return out
  }, [store])

  function persist(next: YearStore) {
    setStore(next)
    if (!saveStore(next)) setNotice('Could not save to this browser (storage full or blocked); data will be lost on reload.')
  }

  async function onFile(year: Year, file: File | undefined) {
    if (!file) return
    setNotice('')
    try {
      const text = await file.text()
      const parsed = parseProductMixCsv(text, file.name, year)
      setErrors((e) => ({ ...e, [year]: undefined }))
      persist({
        ...store,
        years: {
          ...store.years,
          [year]: {
            fileName: file.name,
            uploadedAt: new Date().toISOString(),
            controlNet: parsed.controlNet,
            controlQty: parsed.controlQty,
            dataset: parsed.dataset,
          },
        },
      })
    } catch (err) {
      setErrors((e) => ({ ...e, [year]: err instanceof Error ? err.message : 'Could not read this file.' }))
    }
  }

  function removeYear(year: Year) {
    const years = { ...store.years }
    delete years[year]
    persist({ ...store, years })
  }

  function resetAll() {
    clearStore()
    setStore({ years: {}, period: store.period })
    setErrors({})
    setNotice('Uploaded data cleared from this browser.')
  }

  const period = store.period.trim() || 'Feb–Nov'

  return (
    <div className="app">
      <div className="atmosphere" aria-hidden="true" />
      <header className="top shell">
        <div className="top-bar">
          <div className="pill">Year comparison · {period} · {YEARS.join(' vs ')}</div>
          <div className="top-actions no-print">
            {notice ? <div className="notice">{notice}</div> : null}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()} title="Open print dialog — choose Save as PDF">
              Print / PDF
            </button>
          </div>
        </div>

        {sampleYears.length > 0 ? (
          <div className="panel sample-banner" role="status">
            <strong>SAMPLE DATA</strong>
            <span>
              {sampleYears.join(' and ')} {sampleYears.length > 1 ? 'are' : 'is'} showing invented numbers. Upload the Product Mix CSV
              {sampleYears.length > 1 ? 's' : ''} below to see your real figures.
            </span>
          </div>
        ) : null}

        <section className="panel upload-panel no-print" aria-label="Upload Product Mix CSVs">
          <div className="upload-head">
            <h2>Load your Product Mix exports</h2>
            <p>
              Files are read in this browser only and kept in its local storage — they are never uploaded or sent anywhere.
            </p>
          </div>
          <div className="upload-grid">
            {YEARS.map((y) => {
              const s = store.years[y]
              const net = s?.dataset.totals.netValueOfSales ?? 0
              const matches = s && s.controlNet != null ? Math.abs(s.controlNet - net) < 1 : null
              return (
                <div className="file-field year-slot" key={y}>
                  <span>{y} Product Mix CSV</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    aria-label={`${y} Product Mix CSV`}
                    onChange={(e) => {
                      void onFile(y, e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  {s ? (
                    <em>
                      Loaded {s.fileName} · {s.dataset.totals.productCount} products · net {formatCurrency(net)}
                      {matches === true ? ' · matches file total' : matches === false ? ` · DIFFERS from file total ${formatCurrency(s.controlNet ?? 0)}` : ''}{' '}
                      <button type="button" className="link-btn" onClick={() => removeYear(y)}>Remove</button>
                    </em>
                  ) : (
                    <em>Showing sample data</em>
                  )}
                  {errors[y] ? <p className="form-error">{errors[y]}</p> : null}
                </div>
              )
            })}
          </div>
          <div className="upload-foot">
            <label className="period-field">
              <span>Period label</span>
              <input
                type="text"
                value={store.period}
                maxLength={30}
                onChange={(e) => persist({ ...store, period: e.target.value })}
              />
            </label>
            <p>The exports carry no dates, so the label is only a title — use it to record the months the exports cover.</p>
            <button type="button" className="btn btn-ghost btn-sm danger" onClick={resetAll}>Clear uploaded data</button>
          </div>
        </section>
      </header>

      <main className="shell" id="report">
        <YearReport metrics={metrics} period={period} />
        <footer className="footer">
          <div>{YEARS.join(' vs ')} · {period}</div>
          <div>
            {YEARS.map((y) => `${y}: ${store.years[y] ? store.years[y]!.fileName : 'sample data'}`).join(' · ')}
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
