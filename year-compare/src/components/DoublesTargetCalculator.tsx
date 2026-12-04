import { useMemo, useState } from 'react'
import type { SalesDataset } from '../types'
import { estimateDoublesUplift, formatCurrency, formatNumber, formatPct } from '../lib/analytics'

type Props = { data: SalesDataset; year: number }

function clampPctInput(raw: string, fallbackPct: number): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallbackPct
  return Math.min(100, Math.max(0, n)) / 100
}

export function DoublesTargetCalculator({ data, year }: Props) {
  const [targetInput, setTargetInput] = useState('80')
  const [incentiveTargetInput, setIncentiveTargetInput] = useState('75')
  const [incentivePenceInput, setIncentivePenceInput] = useState('5')

  const targetPct = useMemo(() => clampPctInput(targetInput, 0.8), [targetInput])
  const estimate = useMemo(() => estimateDoublesUplift(data, targetPct), [data, targetPct])
  const alreadyMet =
    estimate.actualPct != null && estimate.targetPct <= estimate.actualPct + 1e-9

  const incentiveTargetPct = useMemo(
    () => clampPctInput(incentiveTargetInput, 0.75),
    [incentiveTargetInput],
  )
  const incentivePence = useMemo(() => {
    const n = Number(incentivePenceInput)
    if (!Number.isFinite(n)) return 5
    return Math.max(0, n)
  }, [incentivePenceInput])

  const incentiveEstimate = useMemo(
    () => estimateDoublesUplift(data, incentiveTargetPct),
    [data, incentiveTargetPct],
  )

  const incentive = useMemo(() => {
    const perDouble = incentivePence / 100
    const doublesAtTarget = incentiveEstimate.doublesQty + incentiveEstimate.upgradesNeeded
    const extraUpsells = incentiveEstimate.upgradesNeeded
    const uplift = incentiveEstimate.upliftNet
    const costAll = doublesAtTarget * perDouble
    const costUpsellsOnly = extraUpsells * perDouble
    const pctAll = uplift > 0 ? costAll / uplift : null
    const pctUpsells = uplift > 0 ? costUpsellsOnly / uplift : null

    return {
      perDouble,
      doublesAtTarget,
      extraUpsells,
      uplift,
      costAll,
      costUpsellsOnly,
      netAll: uplift - costAll,
      netUpsells: uplift - costUpsellsOnly,
      pctAll,
      pctUpsells,
      targetLabel: formatPct(incentiveEstimate.targetPct),
    }
  }, [incentiveEstimate, incentivePence])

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

      <div className="incentive-block" aria-label="Staff incentive calculator">
        <h4>Staff incentive cost</h4>
        <p className="calc-formula">
          Uses its own target (below) and reuses the same uplift logic as the doubles calculator.
        </p>
        <div className="incentive-inputs">
          <label className="calc-target">
            <span>Incentive per double (pence)</span>
            <div className="calc-input-wrap">
              <input
                type="number"
                min={0}
                step={0.1}
                value={incentivePenceInput}
                onChange={(e) => setIncentivePenceInput(e.target.value)}
              />
              <span className="calc-suffix">p</span>
            </div>
          </label>
          <label className="calc-target">
            <span>Target doubles % (incentive model)</span>
            <div className="calc-input-wrap">
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={incentiveTargetInput}
                onChange={(e) => setIncentiveTargetInput(e.target.value)}
              />
              <span className="calc-suffix">%</span>
            </div>
          </label>
        </div>

        <div className="incentive-grid">
          <div>
            <span className="label">Doubles at target</span>
            <strong>{formatNumber(incentive.doublesAtTarget)}</strong>
            <small>{incentive.targetLabel} of {formatNumber(incentiveEstimate.pourBase)} pours</small>
          </div>
          <div>
            <span className="label">Extra doubles (upsells)</span>
            <strong>{formatNumber(incentive.extraUpsells)}</strong>
            <small>vs actual doubles sold</small>
          </div>
          <div>
            <span className="label">Extra revenue uplift</span>
            <strong>{`+${formatCurrency(incentive.uplift)}`}</strong>
            <small>from standard → double upgrades</small>
          </div>
        </div>

        <div className="incentive-grid two-costs">
          <div>
            <span className="label">Incentive cost: all doubles at target</span>
            <strong>{formatCurrency(incentive.costAll)}</strong>
            <small>
              Net gain {formatCurrency(incentive.netAll)} ·
              {' '}
              {incentive.pctAll == null ? '—' : formatPct(incentive.pctAll, 1)} of uplift
            </small>
          </div>
          <div>
            <span className="label">Incentive cost: extra upsells only</span>
            <strong>{formatCurrency(incentive.costUpsellsOnly)}</strong>
            <small>
              Net gain {formatCurrency(incentive.netUpsells)} ·
              {' '}
              {incentive.pctUpsells == null ? '—' : formatPct(incentive.pctUpsells, 1)} of uplift
            </small>
          </div>
        </div>
      </div>
    </article>
  )
}
