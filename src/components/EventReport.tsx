import { useMemo, useState } from 'react'
import type { HourlySalesReport, Product, SalesDataset, StoredEvent } from '../types'
import {
  divisionShare,
  doublesPct,
  formatCurrency,
  formatNumber,
  formatPct,
  shareOfList,
  shotSalesReport,
  spiritsDoublesReport,
  topByRevenue,
  topByVolume,
  topFood,
  topCocktails,
  weekTrendWindow,
  wetCategoryTrendWindow,
  cocktailTop10TrendWindow,
  brunchTrendWindow,
} from '../lib/analytics'
import { ensureHourlySales } from '../lib/hourly'
import {
  brunchAvgDrinksPerPerson,
  brunchPeopleBooked,
  brunchRevenueBreakdown,
  cocktailCategoryPctVsWeek,
  cocktailNetTotal,
  rankBrunchDrinks,
  rankBrunchFood,
} from '../lib/brunch'
import { DoublesTargetCalculator } from './DoublesTargetCalculator'
import { HourlySalesTable } from './HourlySalesTable'
import { WeekTrendComparison } from './WeekTrendComparison'
import { WetCategoryTrends } from './WetCategoryTrends'
import { CocktailTop10Trends } from './CocktailTop10Trends'
import { BrunchTrends } from './BrunchTrends'

type Props = {
  data: SalesDataset
  hourlySales?: HourlySalesReport | null
  exampleCocktails?: Product[]
  brunchRows?: import('../lib/brunch').BrunchRow[]
  allWeeks: StoredEvent[]
  currentWeekId: string
}

export function EventReport({
  data,
  hourlySales,
  exampleCocktails = [],
  brunchRows = [],
  allWeeks,
  currentWeekId,
}: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<'net' | 'volume' | 'name'>('net')

  const topVol = useMemo(() => topByVolume(data, 15), [data])
  const topRev = useMemo(() => topByRevenue(data, 15), [data])
  const foodTop = useMemo(() => topFood(data, 15, 'volume'), [data])
  const volShare = useMemo(() => shareOfList(topVol, data), [data, topVol])
  const revShare = useMemo(() => shareOfList(topRev, data), [data, topRev])
  const wet = useMemo(() => divisionShare(data, 'Wet'), [data])
  const foodDiv = useMemo(() => divisionShare(data, 'Food'), [data])
  const doublesReport = useMemo(() => spiritsDoublesReport(data), [data])
  // includes all Shooters/Bombs + shot-named lines
  const shotsReport = useMemo(() => shotSalesReport(data, 5), [data])
  const cocktailVol = useMemo(() => topCocktails(exampleCocktails, 15, 'volume'), [exampleCocktails])
  const cocktailRev = useMemo(() => topCocktails(exampleCocktails, 15, 'net'), [exampleCocktails])
  const cocktailRevenue = useMemo(() => cocktailNetTotal(exampleCocktails), [exampleCocktails])
  const cocktailPctOfWet = useMemo(
    () => cocktailCategoryPctVsWeek(exampleCocktails, wet.net),
    [exampleCocktails, wet.net],
  )
  const shotPctOfWet = useMemo(
    () => (wet.net ? shotsReport.totalShotNet / wet.net : 0),
    [shotsReport.totalShotNet, wet.net],
  )
  const hourly = useMemo(() => ensureHourlySales(hourlySales), [hourlySales])
  const weekTrend = useMemo(() => weekTrendWindow(allWeeks, currentWeekId, 10), [allWeeks, currentWeekId])
  const wetCatTrend = useMemo(
    () => wetCategoryTrendWindow(allWeeks, currentWeekId, 10),
    [allWeeks, currentWeekId],
  )
  const cocktailTop10Trend = useMemo(
    () => cocktailTop10TrendWindow(allWeeks, currentWeekId, 10, 10),
    [allWeeks, currentWeekId],
  )
  const brunchTrend = useMemo(
    () => brunchTrendWindow(allWeeks, currentWeekId, 10),
    [allWeeks, currentWeekId],
  )
  const categories = useMemo(
    () => [...data.categories].sort((a, b) => b.netValueOfSales - a.netValueOfSales),
    [data],
  )
  const brunchBooked = useMemo(() => brunchPeopleBooked(brunchRows), [brunchRows])
  const brunchAvgDrink = useMemo(() => brunchAvgDrinksPerPerson(brunchRows), [brunchRows])
  const brunchRev = useMemo(
    () => brunchRevenueBreakdown(data.products, exampleCocktails, brunchRows),
    [data.products, exampleCocktails, brunchRows],
  )
  const brunchFood = useMemo(() => rankBrunchFood(brunchRows), [brunchRows])
  const brunchDrinks = useMemo(() => rankBrunchDrinks(brunchRows), [brunchRows])
  const spiritsPctOfWet = useMemo(
    () => (wet.net ? doublesReport.spiritsNet / wet.net : 0),
    [doublesReport.spiritsNet, wet.net],
  )

  const maxVol = topVol[0]?.quantitySold || 1
  const maxRev = topRev[0]?.netValueOfSales || 1
  const maxFood = foodTop[0]?.quantitySold || 1

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = data.products.filter((p) => {
      const matchCat = category === 'all' || p.category === category
      const matchQ =
        !q ||
        p.productName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.subCategory.toLowerCase().includes(q)
      return matchCat && matchQ
    })
    return [...rows].sort((a, b) => {
      if (sort === 'volume') return b.quantitySold - a.quantitySold
      if (sort === 'name') return a.productName.localeCompare(b.productName)
      return b.netValueOfSales - a.netValueOfSales
    })
  }, [data, query, category, sort])

  return (
    <>
      <section id="snapshot">
        <div className="section-head tight"><div><span className="eyebrow">Snapshot</span><h2>Snapshot</h2></div></div>
        <div className="kpi-grid snapshot-kpis-six">
          <article className="panel kpi compact">
            <div className="label">Net total sales</div>
            <div className="value">{formatCurrency(data.totals.netValueOfSales)}</div>
          </article>
          <article className="panel kpi compact">
            <div className="label">Wet net revenue</div>
            <div className="value">{formatCurrency(wet.net)}</div>
            <div className="hint">{formatPct(wet.share)}</div>
          </article>
          <article className="panel kpi compact">
            <div className="label">Food net revenue</div>
            <div className="value">{formatCurrency(foodDiv.net)}</div>
            <div className="hint">{formatPct(foodDiv.share)}</div>
          </article>
          <article className="panel kpi compact">
            <div className="label">Doubles %</div>
            <div className="value">{doublesReport.overallDoublesPct == null ? '—' : formatPct(doublesReport.overallDoublesPct)}</div>
          </article>
          <article className="panel kpi compact">
            <div className="label">Paddle sticks</div>
            <div className="value">{formatNumber(shotsReport.paddleShots)}</div>
          </article>
          <article className="panel kpi compact">
            <div className="label">Cocktail %</div>
            <div className="value">{formatPct(cocktailPctOfWet)}</div>
          </article>
        </div>
      </section>

      <section id="hourly">
        <div className="section-head"><div><span className="eyebrow">Hourly</span><h2>Hourly sales report</h2></div></div>
        <HourlySalesTable report={hourly} />
      </section>

      <section id="rankings">
        <div className="section-head"><div><span className="eyebrow">Leaderboards</span><h2>Top sellers</h2></div></div>
        <div className="rank-grid">
          <RankCard title="By volume" share={`${formatPct(volShare.volumeShare)} of units`} items={topVol} max={maxVol} mode="volume" />
          <RankCard title="By net revenue" share={`${formatPct(revShare.netShare)} of net`} items={topRev} max={maxRev} mode="net" />
        </div>
        <article className="panel rank-card food-board">
          <header><h3>Food top sellers</h3><div className="share">By volume · excl. brunch</div></header>
          <ol className="rank-list food-list">
            {foodTop.map((p) => (
              <li className="rank-row" key={p.id}>
                <span className="rank-num">{p.rank}</span>
                <div className="rank-main">
                  <span className="rank-name">{p.productName}</span>
                  <div className="bar-track"><div className="bar-fill volume" style={{ width: `${(p.quantitySold / maxFood) * 100}%` }} /></div>
                </div>
                <div className="rank-metric">{formatNumber(p.quantitySold)}<small>{formatCurrency(p.netValueOfSales)}</small></div>
              </li>
            ))}
          </ol>
        </article>
        <WetCategoryTrends trend={wetCatTrend} />
      </section>

      <section id="incremental">
        <div className="section-head"><div><span className="eyebrow">Incremental</span><h2>Grow the night</h2></div></div>
        <div className="incremental-grid">
          <article className="panel rank-card" id="spirits-doubles">
            <header><h3>Spirits doubles %</h3><div className="share">{doublesReport.overallDoublesPct == null ? '—' : `${formatPct(doublesReport.overallDoublesPct)} overall`}</div></header>
            <div className="kpi-inline five">
              <div><span className="label">Overall</span><strong>{doublesReport.overallDoublesPct == null ? '—' : formatPct(doublesReport.overallDoublesPct)}</strong></div>
              <div><span className="label">Doubles</span><strong>{formatNumber(doublesReport.overallDoublesQty)}</strong></div>
              <div><span className="label">Standards</span><strong>{formatNumber(doublesReport.overallStandardQty)}</strong></div>
              <div><span className="label">NET revenue</span><strong>{formatCurrency(doublesReport.spiritsNet)}</strong></div>
              <div><span className="label">% of wet</span><strong>{formatPct(spiritsPctOfWet)}</strong></div>
            </div>
            <ol className="rank-list compact">
              {doublesReport.rows.filter((r) => r.pourQty > 0).map((r, i) => (
                <li className="rank-row" key={r.product.id}>
                  <span className="rank-num">{i + 1}</span>
                  <div className="rank-main">
                    <span className="rank-name">{r.product.productName}</span>
                    <span className="rank-meta">{formatNumber(r.doublesQty)} doubles · {formatNumber(r.standardQty)} standard</span>
                  </div>
                  <div className="rank-metric">{r.doublesPct == null ? '—' : formatPct(r.doublesPct)}</div>
                </li>
              ))}
            </ol>
          </article>
          <article className="panel rank-card">
            <header><h3>Shot sales</h3><div className="share">{formatNumber(shotsReport.totalShots)} total</div></header>
            <div className="kpi-inline four">
              <div><span className="label">Total shots</span><strong>{formatNumber(shotsReport.totalShots)}</strong></div>
              <div><span className="label">Paddle shots</span><strong>{formatNumber(shotsReport.paddleShots)}</strong></div>
              <div><span className="label">NET revenue</span><strong>{formatCurrency(shotsReport.totalShotNet)}</strong></div>
              <div><span className="label">% of wet</span><strong>{formatPct(shotPctOfWet)}</strong></div>
            </div>
            <ol className="rank-list">
              {shotsReport.topShots.map((p) => (
                <li className="rank-row" key={p.id}>
                  <span className="rank-num">{p.rank}</span>
                  <div className="rank-main"><span className="rank-name">{p.productName}</span></div>
                  <div className="rank-metric">{formatNumber(p.quantitySold)}</div>
                </li>
              ))}
            </ol>
          </article>
        </div>
        <WeekTrendComparison points={weekTrend} />
        <DoublesTargetCalculator data={data} />
      </section>

      <section id="brunch">
        <div className="section-head">
          <div>
            <span className="eyebrow">Brunch</span>
            <h2>Brunch report</h2>
          </div>
        </div>
        <div className="kpi-grid four brunch-kpis">
          <article className="panel kpi">
            <div className="label">People booked</div>
            <div className="value">{formatNumber(brunchBooked)}</div>
          </article>
          <article className="panel kpi">
            <div className="label">Average drink per person</div>
            <div className="value">{brunchAvgDrink == null ? '—' : brunchAvgDrink.toFixed(2)}</div>
          </article>
          <article className="panel kpi">
            <div className="label">Brunch food revenue</div>
            <div className="value">{formatCurrency(brunchRev.foodNet)}</div>
          </article>
          <article className="panel kpi">
            <div className="label">Brunch wet revenue</div>
            <div className="value">{formatCurrency(brunchRev.wetNet)}</div>
          </article>
        </div>
        <div className="rank-grid brunch-lists">
          <article className="panel rank-card">
            <header><h3>Brunch food by quantity</h3><div className="share">Items sold</div></header>
            <ol className="rank-list">
              {brunchFood.map((r, i) => (
                <li key={`bf-${r.productName}`} className="rank-row">
                  <span className="rank-num">{i + 1}</span>
                  <div className="rank-main">
                    <span className="rank-name">{r.productName}</span>
                    <span className="rank-meta">{r.subCategory}</span>
                  </div>
                  <div className="rank-metric">{formatNumber(r.quantitySold)}</div>
                </li>
              ))}
            </ol>
          </article>
          <article className="panel rank-card">
            <header><h3>Brunch drinks by quantity</h3><div className="share">Items sold</div></header>
            <ol className="rank-list">
              {brunchDrinks.map((r, i) => (
                <li key={`bd-${r.productName}`} className="rank-row">
                  <span className="rank-num">{i + 1}</span>
                  <div className="rank-main">
                    <span className="rank-name">{r.productName}</span>
                    <span className="rank-meta">{r.category} · {r.subCategory}</span>
                  </div>
                  <div className="rank-metric">{formatNumber(r.quantitySold)}</div>
                </li>
              ))}
            </ol>
          </article>
        </div>
        <BrunchTrends trend={brunchTrend} />
      </section>

      <section id="cocktails">
        <div className="section-head">
          <div>
            <span className="eyebrow">Cocktails</span>
            <h2>Cocktail Sales Report</h2>
          </div>
        </div>
        <div className="kpi-grid two">
          <article className="panel kpi">
            <div className="label">Cocktail sales revenue</div>
            <div className="value">{formatCurrency(cocktailRevenue)}</div>
          </article>
          <article className="panel kpi">
            <div className="label">% of NET wet revenue</div>
            <div className="value">{formatPct(cocktailPctOfWet)}</div>
          </article>
        </div>
        <div className="rank-grid">
          <RankCard title="Top 15 by quantity" share="Net > 0 only" items={cocktailVol} max={cocktailVol[0]?.quantitySold || 1} mode="volume" />
          <RankCard title="Top 15 by value" share="By net" items={cocktailRev} max={cocktailRev[0]?.netValueOfSales || 1} mode="net" />
        </div>
        <CocktailTop10Trends trend={cocktailTop10Trend} />
      </section>

      <section id="catalogue">
        <div className="section-head"><div><span className="eyebrow">Catalogue</span><h2>Full product list</h2></div></div>
        <div className="controls">
          <input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.category} value={c.category}>{c.category}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'net' | 'volume' | 'name')}>
            <option value="net">Sort by net</option>
            <option value="volume">Sort by volume</option>
            <option value="name">Sort by name</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Category</th><th className="num">Volume</th><th className="num">Net</th><th className="num">Doubles %</th></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.productName}</strong></td>
                  <td>{p.category}</td>
                  <td className="num">{formatNumber(p.quantitySold)}</td>
                  <td className="num">{formatCurrency(p.netValueOfSales)}</td>
                  <td className="num">{doublesPct(p) == null ? '—' : formatPct(doublesPct(p)!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function RankCard({ title, share, items, max, mode }: {
  title: string
  share: string
  items: ReturnType<typeof topByVolume>
  max: number
  mode: 'volume' | 'net'
}) {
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
                <div className={mode === 'volume' ? 'bar-fill volume' : 'bar-fill'} style={{ width: `${((mode === 'volume' ? p.quantitySold : p.netValueOfSales) / max) * 100}%` }} />
              </div>
            </div>
            <div className="rank-metric">{mode === 'volume' ? formatNumber(p.quantitySold) : formatCurrency(p.netValueOfSales)}</div>
          </li>
        ))}
      </ol>
    </article>
  )
}
