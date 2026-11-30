import { useMemo } from 'react'
import type { WetCategoryTrend } from '../lib/analytics'
import { formatPct, wetCategoryDelta } from '../lib/analytics'

type Props = {
  trend: WetCategoryTrend
}

export function WetCategoryTrends({ trend }: Props) {
  const { categories, weeks } = trend
  const deltas = useMemo(
    () => Object.fromEntries(categories.map((c) => [c, wetCategoryDelta(weeks, c)])),
    [categories, weeks],
  )

  const maxByCat = useMemo(() => {
    const map: Record<string, number> = {}
    for (const c of categories) {
      const vals = weeks
        .map((w) => w.byCategory[c])
        .filter((v): v is number => v != null)
      map[c] = Math.max(0.001, ...vals)
    }
    return map
  }, [categories, weeks])

  return (
    <article className="panel rank-card wet-category-trends" aria-labelledby="wet-cat-title">
      <header>
        <h3 id="wet-cat-title">Wet category · 10 week track</h3>
        <div className="share">% of total sales</div>
      </header>

      <div className="wet-cat-table-wrap">
        <table className="wet-cat-table">
          <thead>
            <tr>
              <th className="cat-col">Category</th>
              {weeks.map((w, i) => (
                <th
                  key={w.eventId ?? `ph-${i}`}
                  className={w.isCurrent ? 'current' : w.isPlaceholder ? 'placeholder' : undefined}
                >
                  {w.label}
                </th>
              ))}
              <th className="delta-col">Δ pp</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((cat) => {
              const d = deltas[cat]
              const deltaLabel =
                d.delta == null
                  ? '—'
                  : `${d.delta >= 0 ? '+' : ''}${(d.delta * 100).toFixed(1)} pp`
              return (
                <tr key={cat}>
                  <th scope="row" className="cat-col">
                    {cat}
                  </th>
                  {weeks.map((w, i) => {
                    const v = w.byCategory[cat]
                    if (w.isPlaceholder || v == null) {
                      return (
                        <td key={w.eventId ?? `ph-${i}`} className="placeholder">
                          <span className="cell-empty">—</span>
                        </td>
                      )
                    }
                    const pctH = (v / maxByCat[cat]) * 100
                    return (
                      <td key={w.eventId ?? i} className={w.isCurrent ? 'current' : undefined}>
                        <div className="cell-spark">
                          <div className="spark-track">
                            <div className="spark-fill" style={{ width: `${pctH}%` }} />
                          </div>
                          <span className="cell-val">{formatPct(v, 1)}</span>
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
