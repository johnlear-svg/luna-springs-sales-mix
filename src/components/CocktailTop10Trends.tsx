import { useMemo } from 'react'
import type { CocktailTop10Trend } from '../lib/analytics'
import { cocktailTrendTotalQty, formatNumber } from '../lib/analytics'

type Props = {
  trend: CocktailTop10Trend
}

export function CocktailTop10Trends({ trend }: Props) {
  const { names, weeks } = trend
  const totals = useMemo(
    () => Object.fromEntries(names.map((n) => [n, cocktailTrendTotalQty(weeks, n)])),
    [names, weeks],
  )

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
              <th className="delta-col">Quantity sold</th>
            </tr>
          </thead>
          <tbody>
            {names.map((name, rank) => (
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
                  return (
                    <td key={w.eventId ?? i} className={w.isCurrent ? 'current' : undefined}>
                      <span className="cell-val">{formatNumber(v)}</span>
                    </td>
                  )
                })}
                <td className="delta-col total-qty">
                  {formatNumber(totals[name] ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  )
}
