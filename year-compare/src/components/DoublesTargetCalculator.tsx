import { useMemo, useState } from 'react'
import type { SalesDataset } from '../types'
import { estimateDoublesUplift, formatCurrency, formatNumber, formatPct } from '../lib/analytics'

type Props = { data: SalesDataset; year: number }

export function DoublesTargetCalculator({ data, year }: Props) {
  const [targetInput, setTargetInput] = useState('80')
  const targetPct = useMemo(() => {
    const n = Number(targetInput)
    if (!Number.isFinite(n)) return 0.8
    return Math.min(100, Math.max(0, n)) / 100
  }, [targetInput])
  const estimate = useMemo(() => estimateDoublesUplift(data, targetPct), [data, targetPct])
  const alreadyMet =
    estimate.actualPct != null && estimate.targetPct <= estimate.actualPct + 1e-9

  return (
    <article className="panel rank-card doubles-calc" aria-labelledby={`doubles-calc-title-${year}`}>
      <header>
        <h3 id={`doubles-calc-title-${year}`}>Doubles target calculator · {year}</h3>
        <div className="share">
          Actual {estimate.actualPct == null ? '—' : formatPct(estimate.actualPct)}
        </div>
      </header>
      <div className="calc-row">
        <label className="calc-target">
          <span>Target doubles %</span>
          <div className="calc-input-wrap">
            <input
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
            />
            <span className="calc-suffix">%</span>
          </div>
        </label>
        <div className="calc-result">
          <span className="label">Estimated uplift</span>
          <strong className={alreadyMet ? 'muted-result' : 'uplift-result'}>
            {estimate.reachable
              ? alreadyMet
                ? '£0'
                : `+${formatCurrency(estimate.upliftNet)}`
              : '—'}
          </strong>
          <small>
            {estimate.reachable
              ? alreadyMet
                ? 'Already at or above this target'
                : `${formatNumber(estimate.upgradesNeeded)} standard → double upgrades`
              : 'Need Double & Standard pours with net'}
          </small>
        </div>
      </div>
      <div className="calc-meta">
        <div>
          <span className="label">Avg £ / Double</span>
          <strong>
            {estimate.avgDoubleNet == null ? '—' : formatCurrency(estimate.avgDoubleNet)}
          </strong>
        </div>
        <div>
          <span className="label">Avg £ / Standard</span>
          <strong>
            {estimate.avgStandardNet == null ? '—' : formatCurrency(estimate.avgStandardNet)}
          </strong>
        </div>
        <div>
          <span className="label">Avg gap</span>
          <strong>{estimate.avgGap == null ? '—' : formatCurrency(estimate.avgGap)}</strong>
        </div>
        <div>
          <span className="label">Pour base</span>
          <strong>{formatNumber(estimate.pourBase)}</strong>
        </div>
      </div>
    </article>
  )
}
