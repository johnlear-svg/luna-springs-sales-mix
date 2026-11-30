import { useMemo } from 'react'
import type { CocktailTop10Trend } from '../lib/analytics'
import { cocktailTrendDelta, formatNumber, formatPct } from '../lib/analytics'

type Props = {
  trend: CocktailTop10Trend
}

export function CocktailTop10Trends({ trend }: Props) {
  const { names, weeks } = trend
  const deltas = useMemo(
    () => Object.fromEntries(names.map((n) => [n, cocktailTrendDelta(weeks, n)])),
    [names, weeks],
  )
  const maxByName = useMemo(() => {
    const map: Record<string, number> = {}
    for (const n of names) {
      const vals = weeks.map((w) => w.byName[n]).filter((v): v is number => v != null)
      map[n] = Math.max(1, ...vals)
    }
    return map
  }, [names, weeks])

  return (
    <article className="panel rank-card cocktail-top10-trends" aria-labelledby="cocktail-trend-title">
      <header>
        <h3 id="cocktail-trend-title">Top 10 cocktails · 10 week track</h3>
        <div className="share">Quantity sold</div>
      </header>

      <div className="wet-cat-table-wrap">
        <table className="wet-cat-table cocktail-trend-table">
          <thead>
            <tr>
              <th className="cat-col">Cocktail</th>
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
            {names.map((name, rank) => {
              const d = deltas[name]
              const deltaLabel =
                d.delta == null
                  ? '—'
                  : `${d.delta >= 0 ? '+' : ''}${formatNumber(d.delta)}${
                      d.deltaPct == null ? '' : ` (${d.deltaPct >= 0 ? '+' : ''}${formatPct(d.deltaPct, 0)})`
                    }`
              return (
                <tr key={name}>
                  <th scope="row" className="cat-col">
                    <span className="trend-rank">{rank + 1}</span>
                    {name}
                  </th>
                  {weeks.map((w, i) => {
                    const v = w.byName[name]
                    if (w.isPlaceholder || v == null) {
                      return (
                        <td key={w.eventId ?? `ph-${i}`} className="placeholder">
                          <span className="cell-empty">—</span>
                        </td>
                      )
                    }
                    const pctH = (v / maxByName[name]) * 100
                    return (
                      <td key={w.eventId ?? i} className={w.isCurrent ? 'current' : undefined}>
                        <div className="cell-spark">
                          <div className="spark-track">
                            <div className="spark-fill cocktail" style={{ width: `${pctH}%` }} />
                          </div>
                          <span className="cell-val">{formatNumber(v)}</span>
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
