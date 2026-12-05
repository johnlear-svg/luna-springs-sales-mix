import { useCallback, useEffect, useMemo, useState } from 'react'
import { YearReport } from '@year/components/YearReport'
import { formatCurrency } from '@year/lib/analytics'
import { applyCategoryOverrides } from '@year/lib/overrides'
import { parseProductMixCsv } from '@year/lib/productMix'
import { YEARS, type Year, type YearStore } from '@year/lib/storage'
import { computeMetrics, type YearMetrics } from '@year/lib/yearMetrics'
import { clearYearStore, deleteYear, fetchYearStore, saveYearStore } from '../api'

export function YearView() {
  const [store, setStore] = useState<YearStore>({ years: {}, period: 'Feb–Nov' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<Year, string>>>({})
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setStore(await fetchYearStore())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load year comparison')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const missingYears = YEARS.filter((y) => !store.years[y])
  const ready = missingYears.length === 0

  const metrics = useMemo(() => {
    if (!ready) return null
    const out = {} as Record<Year, YearMetrics>
    for (const y of YEARS) {
      out[y] = computeMetrics(applyCategoryOverrides(store.years[y]!.dataset))
    }
    return out
  }, [store, ready])

  async function persist(next: YearStore) {
    setSaving(true)
    setError('')
    try {
      await saveYearStore(next)
      setStore(next)
      setNotice('Saved to server')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  async function onFile(year: Year, file: File | undefined) {
    if (!file) return
    setNotice('')
    setError('')
    try {
      const text = await file.text()
      const parsed = parseProductMixCsv(text, file.name, year)
      setErrors((e) => ({ ...e, [year]: undefined }))
      await persist({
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
      setErrors((e) => ({
        ...e,
        [year]: err instanceof Error ? err.message : 'Could not read this file.',
      }))
    }
  }

  async function removeYear(year: Year) {
    setSaving(true)
    try {
      const years = await deleteYear(year)
      setStore((s) => ({ ...s, years }))
      setNotice(`Removed ${year}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove year')
    } finally {
      setSaving(false)
    }
  }

  async function resetAll() {
    if (!window.confirm('Clear both year uploads from the server?')) return
    setSaving(true)
    try {
      await clearYearStore()
      setStore({ years: {}, period: store.period })
      setErrors({})
      setNotice('Uploaded year data cleared')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear')
    } finally {
      setSaving(false)
    }
  }

  const period = store.period.trim() || 'Feb–Nov'

  if (loading) {
    return <div className="shell loading">Loading year comparison…</div>
  }

  return (
    <div className="view-year">
      <section className="panel upload-panel no-print" aria-label="Upload Product Mix CSVs">
        <div className="upload-head">
          <h2>Load your Product Mix exports</h2>
          <p>
            Upload the {YEARS.join(' and ')} annual Product Mix CSVs (Feb–Nov). Files are parsed in
            this browser; the organised totals are saved on the server for every signed-in device.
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
                  disabled={saving}
                  onChange={(e) => {
                    void onFile(y, e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                {s ? (
                  <em>
                    Loaded {s.fileName} · {s.dataset.totals.productCount} products · net{' '}
                    {formatCurrency(net)}
                    {matches === true
                      ? ' · matches file total'
                      : matches === false
                        ? ` · DIFFERS from file total ${formatCurrency(s.controlNet ?? 0)}`
                        : ''}{' '}
                    <button type="button" className="link-btn" onClick={() => void removeYear(y)}>
                      Remove
                    </button>
                  </em>
                ) : (
                  <em>Not uploaded yet</em>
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
              disabled={saving}
              onChange={(e) => {
                const next = { ...store, period: e.target.value }
                setStore(next)
              }}
              onBlur={() => void persist(store)}
            />
          </label>
          <p>
            The exports carry no dates, so the label is only a title — use it to record the months the
            exports cover.
          </p>
          <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => void resetAll()}>
            Clear uploaded data
          </button>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        {notice ? <p className="notice">{notice}</p> : null}
      </section>

      {!ready || !metrics ? (
        <section className="panel empty-state" role="status">
          <h2>Upload your sheets</h2>
          <p>
            The year comparison (doubles target calculator, staff incentive calculator, BuzzBallz and
            Hooch in cocktails, and brunch) appears once both {YEARS.join(' and ')} Product Mix CSVs
            are saved.
            {missingYears.length ? ` Still needed: ${missingYears.join(', ')}.` : ''}
          </p>
        </section>
      ) : (
        <>
          <YearReport metrics={metrics} period={period} />
          <footer className="footer">
            <div>
              {YEARS.join(' vs ')} · {period}
            </div>
            <div>{YEARS.map((y) => `${y}: ${store.years[y]!.fileName}`).join(' · ')}</div>
          </footer>
        </>
      )}
    </div>
  )
}
