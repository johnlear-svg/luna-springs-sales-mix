import { useMemo, useState } from 'react'
import type { Product, RankedProduct } from '../types'
import { doublesPct, formatCurrency, formatNumber, formatPct, isShotProduct } from '../lib/analytics'
import type { YearMetrics } from '../lib/yearMetrics'
import { YEARS, type Year } from '../lib/storage'
import { DoublesTargetCalculator } from './DoublesTargetCalculator'
import { isBrunchJug } from '../lib/brunch'

type Props = {
  metrics: Record<Year, YearMetrics>
  period: string
}

const [Y1, Y2] = YEARS

function pctChange(a: number, b: number): string {
  if (!a) return b ? 'new' : '—'
  const d = (b - a) / a
  if (Math.abs(d) > 9.99) return d > 0 ? '>+999%' : '<-999%'
  return `${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)}%`
}

function ppLabel(deltaPp: number): string {
  const v = Math.abs(deltaPp) < 0.05 ? 0 : deltaPp
  return `${v > 0 ? '+' : ''}${v.toFixed(1)} pp`
}

function ppChange(a: number | null, b: number | null): string {
  if (a == null || b == null) return '—'
  return ppLabel((b - a) * 100)
}

function tone(a: number | null, b: number | null): string {
  if (a == null || b == null || a === b) return ''
  return b > a ? 'up' : 'down'
}

function YearTag({ year }: { year: Year }) {
  return <span className={`yr-tag y${year === Y1 ? '1' : '2'}`}>{year}</span>
}

type Kpi = {
  label: string
  a: number | null
  b: number | null
  fmt: (n: number) => string
  mode: 'pct' | 'abs'
  hintA?: string
  hintB?: string
}

function KpiCompare({ k }: { k: Kpi }) {
  const f = (n: number | null) => (n == null ? '—' : k.fmt(n))
  return (
    <article className="panel kpi compact cmp-kpi">
      <div className="label">{k.label}</div>
      <div className="cmp-line"><YearTag year={Y1} /><span className="cmp-val">{f(k.a)}</span>{k.hintA ? <small>{k.hintA}</small> : null}</div>
      <div className="cmp-line"><YearTag year={Y2} /><span className="cmp-val">{f(k.b)}</span>{k.hintB ? <small>{k.hintB}</small> : null}</div>
      <div className={`cmp-delta ${tone(k.a, k.b)}`}>
        {k.mode === 'pct' ? ppChange(k.a, k.b) : k.a != null && k.b != null ? pctChange(k.a, k.b) : '—'}
      </div>
    </article>
  )
}

function RankCard({ title, share, items, mode }: {
  title: string
  share: string
  items: RankedProduct[]
  mode: 'volume' | 'net'
}) {
  const max = items[0] ? (mode === 'volume' ? items[0].quantitySold : items[0].netValueOfSales) || 1 : 1
  return (
    <article className="panel rank-card">
      <header><h3>{title}</h3><div className="share">{share}</div></header>
      <ol className="rank-list">
        {items.map((p) => (
          <li className="rank-row" key={`${mode}-${p.id}`}>
            <span className="rank-num">{p.rank}</span>
            <div className="rank-main">
              <span className="rank-name">{p.productName}</span>
              <div className="bar-track">
                <div
                  className={mode === 'volume' ? 'bar-fill volume' : 'bar-fill'}
                  style={{ width: `${((mode === 'volume' ? p.quantitySold : p.netValueOfSales) / max) * 100}%` }}
                />
              </div>
            </div>
            <div className="rank-metric">
              {mode === 'volume' ? formatNumber(p.quantitySold) : formatCurrency(p.netValueOfSales)}
              <small>{mode === 'volume' ? formatCurrency(p.netValueOfSales) : `${formatNumber(p.quantitySold)} units`}</small>
            </div>
          </li>
        ))}
      </ol>
    </article>
  )
}

function BrunchList({ title, share, items, jugs }: { title: string; share: string; items: Product[]; jugs?: boolean }) {
  const max = items[0]?.quantitySold || 1
  return (
    <article className="panel rank-card">
      <header><h3>{title}</h3><div className="share">{share}</div></header>
      <ol className="rank-list compact">
        {items.map((p, i) => (
          <li className="rank-row" key={p.id}>
            <span className="rank-num">{i + 1}</span>
            <div className="rank-main">
              <span className="rank-name">{p.productName}</span>
              <div className="bar-track"><div className="bar-fill volume" style={{ width: `${(p.quantitySold / max) * 100}%` }} /></div>
            </div>
            <div className="rank-metric">
              {formatNumber(p.quantitySold)}
              <small>{jugs && isBrunchJug(p) ? `${formatNumber(p.quantitySold * 4)} drinks` : formatCurrency(p.netValueOfSales)}</small>
            </div>
          </li>
        ))}
      </ol>
    </article>
  )
}

function Heading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return <div className="section-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div></div>
}

export function YearReport({ metrics, period }: Props) {
  const m1 = metrics[Y1]
  const m2 = metrics[Y2]
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<'net2' | 'net1' | 'vol2' | 'name'>('net2')
  const [showAll, setShowAll] = useState(false)

  const headline: Kpi[] = [
    { label: 'Net total sales', a: m1.net, b: m2.net, fmt: formatCurrency, mode: 'abs' },
    { label: 'Wet net revenue', a: m1.wet.net, b: m2.wet.net, fmt: formatCurrency, mode: 'abs', hintA: formatPct(m1.wet.share), hintB: formatPct(m2.wet.share) },
    { label: 'Food net revenue', a: m1.food.net, b: m2.food.net, fmt: formatCurrency, mode: 'abs', hintA: formatPct(m1.food.share), hintB: formatPct(m2.food.share) },
    { label: 'Doubles %', a: m1.doubles.overallDoublesPct, b: m2.doubles.overallDoublesPct, fmt: (n) => formatPct(n), mode: 'pct' },
    { label: 'Paddle sticks', a: m1.shots.paddleShots, b: m2.shots.paddleShots, fmt: formatNumber, mode: 'abs' },
    { label: 'Cocktail % of wet', a: m1.cocktailPctOfWet, b: m2.cocktailPctOfWet, fmt: (n) => formatPct(n), mode: 'pct' },
  ]
  const secondary: Kpi[] = [
    { label: 'Net excl. door charge', a: m1.netExDoor, b: m2.netExDoor, fmt: formatCurrency, mode: 'abs' },
    { label: 'Door charge net', a: m1.doorNet, b: m2.doorNet, fmt: formatCurrency, mode: 'abs' },
    { label: 'Units sold', a: m1.units, b: m2.units, fmt: formatNumber, mode: 'abs' },
    { label: 'Total shots', a: m1.shots.totalShots, b: m2.shots.totalShots, fmt: formatNumber, mode: 'abs' },
    { label: 'Shot net revenue', a: m1.shots.totalShotNet, b: m2.shots.totalShotNet, fmt: formatCurrency, mode: 'abs' },
    { label: 'Cocktail net revenue', a: m1.cocktailNet, b: m2.cocktailNet, fmt: formatCurrency, mode: 'abs' },
  ]

  const b1 = m1.brunch
  const b2 = m2.brunch
  const pctBrunchWet = (b: typeof b1) => (b.packageNet + b.foodNet ? b.packageNet / (b.packageNet + b.foodNet) : null)
  const brunchKpis: Kpi[] = [
    { label: 'People booked', a: b1.peopleBooked, b: b2.peopleBooked, fmt: formatNumber, mode: 'abs' },
    { label: 'Avg drinks per person', a: b1.avgDrinksPerPerson, b: b2.avgDrinksPerPerson, fmt: (n) => n.toFixed(2), mode: 'abs', hintA: b1.triggerPerPerson == null ? undefined : `${b1.triggerPerPerson.toFixed(2)} via brunch-wet button`, hintB: b2.triggerPerPerson == null ? undefined : `${b2.triggerPerPerson.toFixed(2)} via brunch-wet button` },
    { label: 'Brunch food revenue', a: b1.foodNet, b: b2.foodNet, fmt: formatCurrency, mode: 'abs' },
    { label: 'Brunch wet revenue (packages)', a: b1.packageNet, b: b2.packageNet, fmt: formatCurrency, mode: 'abs', hintA: formatPct(pctBrunchWet(b1) ?? 0) + ' wet', hintB: formatPct(pctBrunchWet(b2) ?? 0) + ' wet' },
    { label: 'Packages sold', a: b1.packagesSold, b: b2.packagesSold, fmt: formatNumber, mode: 'abs' },
    { label: 'Avg net / package', a: b1.avgPackageNet, b: b2.avgPackageNet, fmt: formatCurrency, mode: 'abs' },
  ]

  const wetRows = useMemo(() => {
    const cats = new Map<string, { a: number; b: number; sa: number; sb: number }>()
    for (const c of m1.wetCategories) cats.set(c.category, { a: c.net, b: 0, sa: c.share, sb: 0 })
    for (const c of m2.wetCategories) {
      const row = cats.get(c.category) ?? { a: 0, b: 0, sa: 0, sb: 0 }
      row.b = c.net
      row.sb = c.share
      cats.set(c.category, row)
    }
    return [...cats.entries()]
      .map(([category, v]) => ({ category, ...v }))
      .sort((x, y) => y.a + y.b - (x.a + x.b))
  }, [m1, m2])

  const catalogue = useMemo(() => {
    const map = new Map<string, { name: string; category: string; q1: number; n1: number; q2: number; n2: number; p1: Product | null; p2: Product | null }>()
    const add = (p: Product, which: 1 | 2) => {
      const key = `${p.category}|${p.productName}`
      const row = map.get(key) ?? { name: p.productName, category: p.category, q1: 0, n1: 0, q2: 0, n2: 0, p1: null, p2: null }
      if (which === 1) {
        row.q1 += p.quantitySold
        row.n1 += p.netValueOfSales
        row.p1 = p
      } else {
        row.q2 += p.quantitySold
        row.n2 += p.netValueOfSales
        row.p2 = p
      }
      map.set(key, row)
    }
    for (const p of m1.data.products) add(p, 1)
    for (const p of m2.data.products) add(p, 2)
    return [...map.values()]
  }, [m1, m2])

  const categories = useMemo(() => [...new Set(catalogue.map((r) => r.category))].sort(), [catalogue])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = catalogue.filter(
      (r) => (category === 'all' || r.category === category) && (!q || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)),
    )
    rows.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'net1') return b.n1 - a.n1
      if (sort === 'vol2') return b.q2 - a.q2
      return b.n2 - a.n2
    })
    return rows
  }, [catalogue, query, category, sort])

  const shown = showAll ? filtered : filtered.slice(0, 100)
  return (
    <>
      <section id="snapshot">
        <div className="section-head tight">
          <div><span className="eyebrow">Snapshot · {period}</span><h2>{Y1} vs {Y2}</h2></div>
        </div>
        <div className="kpi-grid snapshot-kpis-six">
          {headline.map((k) => <KpiCompare key={k.label} k={k} />)}
        </div>
        <div className="kpi-grid snapshot-kpis-six cmp-secondary">
          {secondary.map((k) => <KpiCompare key={k.label} k={k} />)}
        </div>
      </section>

      <section id="rankings">
        <Heading eyebrow="Leaderboards" title="Top sellers" />
        <p className="cmp-note">Softs are excluded from volume rankings; door charge and trigger-button lines are excluded from all leaderboards.</p>
        <div className="rank-grid">
          <RankCard title={`By volume · ${Y1}`} share={`${formatPct(m1.volShare.volumeShare)} of units`} items={m1.topVol} mode="volume" />
          <RankCard title={`By volume · ${Y2}`} share={`${formatPct(m2.volShare.volumeShare)} of units`} items={m2.topVol} mode="volume" />
          <RankCard title={`By net revenue · ${Y1}`} share={`${formatPct(m1.revShare.netShare)} of net`} items={m1.topRev} mode="net" />
          <RankCard title={`By net revenue · ${Y2}`} share={`${formatPct(m2.revShare.netShare)} of net`} items={m2.topRev} mode="net" />
          <RankCard title={`Food top sellers · ${Y1}`} share="By volume · excl. brunch" items={m1.topFood} mode="volume" />
          <RankCard title={`Food top sellers · ${Y2}`} share="By volume · excl. brunch" items={m2.topFood} mode="volume" />
        </div>

        <article className="panel rank-card wet-category-trends cmp-wet">
          <header>
            <h3>Wet category · {Y1} vs {Y2}</h3>
            <div className="share">% of total sales</div>
          </header>
          <div className="wet-cat-table-wrap">
            <table className="wet-cat-table">
              <thead>
                <tr>
                  <th className="cat-col">Category</th>
                  <th>{Y1} net</th>
                  <th>{Y1} %</th>
                  <th>{Y2} net</th>
                  <th>{Y2} %</th>
                  <th className="delta-col">Δ pp</th>
                </tr>
              </thead>
              <tbody>
                {wetRows.map((r) => {
                  const d = (r.sb - r.sa) * 100
                  return (
                    <tr key={r.category}>
                      <th scope="row" className="cat-col">{r.category}</th>
                      <td><span className="cell-val">{formatCurrency(r.a)}</span></td>
                      <td><span className="cell-val">{formatPct(r.sa, 1)}</span></td>
                      <td><span className="cell-val">{formatCurrency(r.b)}</span></td>
                      <td><span className="cell-val">{formatPct(r.sb, 1)}</span></td>
                      <td className={`delta-col ${d >= 0.05 ? 'up' : d <= -0.05 ? 'down' : ''}`}>{ppLabel(d)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section id="incremental">
        <Heading eyebrow="Incremental" title="Grow the night" />
        <div className="rank-grid">
          {([m1, m2] as const).map((m, i) => {
            const y = YEARS[i]
            return (
              <article className="panel rank-card" key={`d-${y}`}>
                <header><h3>Spirits doubles % · {y}</h3><div className="share">{m.doubles.overallDoublesPct == null ? '—' : `${formatPct(m.doubles.overallDoublesPct)} overall`}</div></header>
                <div className="kpi-inline four">
                  <div><span className="label">Doubles</span><strong>{formatNumber(m.doubles.overallDoublesQty)}</strong></div>
                  <div><span className="label">Standards</span><strong>{formatNumber(m.doubles.overallStandardQty)}</strong></div>
                  <div><span className="label">NET revenue</span><strong>{formatCurrency(m.doubles.spiritsNet)}</strong></div>
                  <div><span className="label">% of wet</span><strong>{formatPct(m.spiritsPctOfWet)}</strong></div>
                </div>
                <ol className="rank-list compact">
                  {m.doubles.rows.filter((r) => r.pourQty > 0).slice(0, 20).map((r, n) => (
                    <li className="rank-row" key={r.product.id}>
                      <span className="rank-num">{n + 1}</span>
                      <div className="rank-main">
                        <span className="rank-name">{r.product.productName}</span>
                        <span className="rank-meta">{formatNumber(r.doublesQty)} doubles · {formatNumber(r.standardQty)} standard</span>
                      </div>
                      <div className="rank-metric">{r.doublesPct == null ? '—' : formatPct(r.doublesPct)}</div>
                    </li>
                  ))}
                </ol>
              </article>
            )
          })}
          {([m1, m2] as const).map((m, i) => {
            const y = YEARS[i]
            return (
              <article className="panel rank-card" key={`s-${y}`}>
                <header><h3>Shot sales · {y}</h3><div className="share">{formatNumber(m.shots.totalShots)} total</div></header>
                <div className="kpi-inline four">
                  <div><span className="label">Total shots</span><strong>{formatNumber(m.shots.totalShots)}</strong></div>
                  <div><span className="label">Paddle sticks</span><strong>{formatNumber(m.shots.paddleShots)}</strong></div>
                  <div><span className="label">NET revenue</span><strong>{formatCurrency(m.shots.totalShotNet)}</strong></div>
                  <div><span className="label">% of wet</span><strong>{formatPct(m.shotPctOfWet)}</strong></div>
                </div>
                <ol className="rank-list">
                  {m.shots.topShots.map((p) => (
                    <li className="rank-row" key={p.id}>
                      <span className="rank-num">{p.rank}</span>
                      <div className="rank-main"><span className="rank-name">{p.productName}</span></div>
                      <div className="rank-metric">{formatNumber(p.quantitySold)}</div>
                    </li>
                  ))}
                </ol>
              </article>
            )
          })}
        </div>
        <div className="rank-grid calc-grid">
          <DoublesTargetCalculator data={m1.data} year={Y1} />
          <DoublesTargetCalculator data={m2.data} year={Y2} />
        </div>
      </section>

      <section id="brunch">
        <Heading eyebrow="Brunch" title="Brunch report" />
        <p className="cmp-note">
          The exports have no dates or brunch time window. Covers = Food Brunch items sold (one per guest); wet revenue = the “Brunch £xx” package tickets booked under Wet Misc;
          drinks = Cocktail Sharers lines (the brunch jugs), each counted as 4 drinks.
        </p>
        <div className="kpi-grid snapshot-kpis-six">
          {brunchKpis.map((k) => <KpiCompare key={k.label} k={k} />)}
        </div>
        <div className="rank-grid">
          <BrunchList title={`Brunch food by quantity · ${Y1}`} share="Food Brunch items" items={m1.brunch.foodItems} />
          <BrunchList title={`Brunch food by quantity · ${Y2}`} share="Food Brunch items" items={m2.brunch.foodItems} />
          <BrunchList title={`Brunch jugs & sharers · ${Y1}`} share="Jug = 4 drinks" items={m1.brunch.drinkItems} jugs />
          <BrunchList title={`Brunch jugs & sharers · ${Y2}`} share="Jug = 4 drinks" items={m2.brunch.drinkItems} jugs />
          <BrunchList title={`Brunch packages · ${Y1}`} share="Tickets sold" items={m1.brunch.packages} />
          <BrunchList title={`Brunch packages · ${Y2}`} share="Tickets sold" items={m2.brunch.packages} />
        </div>
      </section>

      <section id="cocktails">
        <Heading eyebrow="Cocktails" title="Cocktail sales" />
        <div className="rank-grid">
          <RankCard title={`Top 15 by quantity · ${Y1}`} share="Net > 0 only" items={m1.cocktailVol} mode="volume" />
          <RankCard title={`Top 15 by quantity · ${Y2}`} share="Net > 0 only" items={m2.cocktailVol} mode="volume" />
          <RankCard title={`Top 15 by value · ${Y1}`} share="By net" items={m1.cocktailRev} mode="net" />
          <RankCard title={`Top 15 by value · ${Y2}`} share="By net" items={m2.cocktailRev} mode="net" />
        </div>
      </section>

      <section id="catalogue">
        <Heading eyebrow="Catalogue" title={`Product list · ${Y1} vs ${Y2}`} />
        <div className="controls no-print">
          <input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="net2">Sort by {Y2} net</option>
            <option value="net1">Sort by {Y1} net</option>
            <option value="vol2">Sort by {Y2} volume</option>
            <option value="name">Sort by name</option>
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show top 100' : `Show all ${filtered.length}`}
          </button>
        </div>
        <div className="table-wrap">
          <table className="cmp-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th className="num">{Y1} vol</th>
                <th className="num">{Y2} vol</th>
                <th className="num">Vol Δ</th>
                <th className="num">{Y1} net</th>
                <th className="num">{Y2} net</th>
                <th className="num">Net Δ</th>
                <th className="num">Dbl % {Y1}→{Y2}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const d1 = r.p1 ? doublesPct(r.p1) : null
                const d2 = r.p2 ? doublesPct(r.p2) : null
                const isShot = (r.p2 && isShotProduct(r.p2)) || (r.p1 && isShotProduct(r.p1))
                return (
                  <tr key={`${r.category}|${r.name}`}>
                    <td><strong>{r.name}</strong>{isShot ? <span className="cmp-badge">shot</span> : null}</td>
                    <td>{r.category}</td>
                    <td className="num">{formatNumber(r.q1)}</td>
                    <td className="num">{formatNumber(r.q2)}</td>
                    <td className={`num ${tone(r.q1, r.q2)}`}>{pctChange(r.q1, r.q2)}</td>
                    <td className="num">{formatCurrency(r.n1)}</td>
                    <td className="num">{formatCurrency(r.n2)}</td>
                    <td className={`num ${tone(r.n1, r.n2)}`}>{pctChange(r.n1, r.n2)}</td>
                    <td className="num">{d1 == null && d2 == null ? '—' : `${d1 == null ? '—' : formatPct(d1, 0)} → ${d2 == null ? '—' : formatPct(d2, 0)}`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
