import type { WeekTrendPoint } from '../lib/analytics'
import { formatNumber, formatPct } from '../lib/analytics'

type Props = {
  points: WeekTrendPoint[]
}

function paddleShare(p: WeekTrendPoint): number | null {
  if (p.paddlePctOfWetNet != null) return p.paddlePctOfWetNet
  return p.paddlePctOfWet
}

export function WeekTrendComparison({ points }: Props) {
  const doublesVals = points.map((p) => p.doublesPct).filter((v): v is number => v != null)
  const paddleVals = points.map((p) => p.paddleShots).filter((v): v is number => v != null)
  const maxDoubles = Math.max(0.01, ...doublesVals, 1)
  const maxPaddle = Math.max(1, ...paddleVals)

  return (
    <article className="panel rank-card week-trend" aria-labelledby="week-trend-title">
      <header>
        <h3 id="week-trend-title">10 week trend</h3>
        <div className="share">Doubles % · Paddle shots</div>
      </header>

      <h4 className="subhead">Doubles %</h4>
      <div className="trend-chart" role="img" aria-label="Doubles percent by week">
        {points.map((p, i) => (
          <div
            key={`d-${p.eventId ?? i}`}
            className={`trend-col${p.isCurrent ? ' current' : ''}${p.isPlaceholder ? ' placeholder' : ''}`}
          >
            <div className="trend-bar-track">
              {p.isPlaceholder || p.doublesPct == null ? (
                <div className="trend-empty" />
              ) : (
                <div
                  className="trend-bar doubles"
                  style={{ height: `${(p.doublesPct / maxDoubles) * 100}%` }}
                  title={formatPct(p.doublesPct)}
                />
              )}
            </div>
            <span className="trend-val">
              {p.isPlaceholder || p.doublesPct == null ? '—' : formatPct(p.doublesPct, 0)}
            </span>
            <span className="trend-label">{p.label}</span>
          </div>
        ))}
      </div>

      <h4 className="subhead">Paddle shot sales · count &amp; % of wet</h4>
      <div className="trend-chart paddle-trend" role="img" aria-label="Paddle shots and share of wet by week">
        {points.map((p, i) => {
          const share = paddleShare(p)
          return (
            <div
              key={`p-${p.eventId ?? i}`}
              className={`trend-col${p.isCurrent ? ' current' : ''}${p.isPlaceholder ? ' placeholder' : ''}`}
            >
              <div className="trend-bar-track">
                {p.isPlaceholder || p.paddleShots == null ? (
                  <div className="trend-empty" />
                ) : (
                  <div
                    className="trend-bar paddle"
                    style={{ height: `${(p.paddleShots / maxPaddle) * 100}%` }}
                    title={`${formatNumber(p.paddleShots)} · ${share == null ? '—' : formatPct(share)} of wet`}
                  />
                )}
              </div>
              <span className="trend-val">
                {p.isPlaceholder || p.paddleShots == null ? '—' : formatNumber(p.paddleShots)}
              </span>
              <span className="trend-val share-val">
                {p.isPlaceholder || share == null ? '—' : formatPct(share, 2)}
              </span>
              <span className="trend-label">{p.label}</span>
            </div>
          )
        })}
      </div>
    </article>
  )
}
