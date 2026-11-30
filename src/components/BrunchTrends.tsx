import { useMemo } from 'react'
import type { BrunchTrend, BrunchTrendMetricKey } from '../lib/analytics'
import { brunchTrendDelta, formatCurrency, formatNumber, formatPct } from '../lib/analytics'

type Props = {
  trend: BrunchTrend
}

const ROWS: { key: BrunchTrendMetricKey; label: string; kind: 'int' | 'avg' | 'money' }[] = [
  { key: 'peopleBooked', label: 'People booked', kind: 'int' },
  { key: 'avgDrinksPerPerson', label: 'Average drink per person', kind: 'avg' },
  { key: 'totalRevenue', label: 'Brunch total revenue', kind: 'money' },
]

function formatCell(
  kind: 'int' | 'avg' | 'money',
  v: number,
): string {
  if (kind === 'money') return formatCurrency(v)
  if (kind === 'avg') return v.toFixed(2)
  return formatNumber(v)
}

function formatDelta(
  kind: 'int' | 'avg' | 'money',
  delta: number,
  deltaPct: number | null,
): string {
  const sign = delta >= 0 ? '+' : ''
  const main =
    kind === 'money'
      ? `${sign}${formatCurrency(delta)}`
      : kind === 'avg'
        ? `${sign}${delta.toFixed(2)}`
        : `${sign}${formatNumber(delta)}`
  const pct =
    deltaPct == null ? '' : ` (${deltaPct >= 0 ? '+' : ''}${formatPct(deltaPct, 0)})`
  return `${main}${pct}`
}

export function BrunchTrends({ trend }: Props) {
  const { weeks } = trend
  const deltas = useMemo(
    () => Object.fromEntries(ROWS.map((r) => [r.key, brunchTrendDelta(weeks, r.key)])),
    [weeks],
  )
  const maxByKey = useMemo(() => {
    const map: Record<BrunchTrendMetricKey, number> = {
      peopleBooked: 1,
      avgDrinksPerPerson: 0.01,
      totalRevenue: 1,
    }
    for (const row of ROWS) {
      const vals = weeks.map((w) => w[row.key]).filter((v): v is number => v != null)
      map[row.key] = Math.max(map[row.key], ...vals)
    }
    return map
  }, [weeks])

  return (
    <article className="panel rank-card brunch-trends" aria-labelledby="brunch-trend-title">
      <header>
        <h3 id="brunch-trend-title">Brunch · 10 week track</h3>
        <div className="share">People · drinks · revenue</div>
      </header>

      <div className="wet-cat-table-wrap">
        <table className="wet-cat-table brunch-trend-table">
          <thead>
            <tr>
              <th className="cat-col">Metric</th>
              {weeks.map((w, i) => (
                <th
                  key={w.eventId ?? `ph-${i}`}
                  className={w.isCurrent ? 'current' : w.isPlaceholder ? 'placeholder' : undefined}
                >
                  {w.label}
                </th>
              ))}
              <th className="delta-col">Δ</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const d = deltas[row.key]
              const deltaLabel =
                d.delta == null ? '—' : formatDelta(row.kind, d.delta, d.deltaPct)
              return (
                <tr key={row.key}>
                  <th scope="row" className="cat-col">
                    {row.label}
                  </th>
                  {weeks.map((w, i) => {
                    const v = w[row.key]
                    if (w.isPlaceholder || v == null) {
                      return (
                        <td key={w.eventId ?? `ph-${i}`} className="placeholder">
                          <span className="cell-empty">—</span>
                        </td>
                      )
                    }
                    const pctH = (v / maxByKey[row.key]) * 100
                    return (
                      <td key={w.eventId ?? i} className={w.isCurrent ? 'current' : undefined}>
                        <div className="cell-spark">
                          <div className="spark-track">
                            <div className="spark-fill brunch" style={{ width: `${pctH}%` }} />
                          </div>
                          <span className="cell-val">{formatCell(row.kind, v)}</span>
                        </div>
                      </td>
                    )
                  })}
                  <td
                    className={`delta-col${
                      d.delta == null ? '' : d.delta >= 0 ? ' up' : ' down'
                    }`}
                  >
                    {deltaLabel}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </article>
  )
}
