import type { Product, RankedProduct, SalesDataset, StoredEvent } from '../types'

export function formatCurrency(n: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: n >= 1000 ? 0 : 2,
  }).format(n)
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: n % 1 === 0 ? 0 : 1,
  }).format(n)
}

export function formatPct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)}%`
}

export function formatEventDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function parseAttendees(raw: string | number | null | undefined): number | null {
  if (raw == null || raw === '') return null
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim())
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n)
}

export function spendPerHead(net: number, attendees: number | null | undefined): number | null {
  const heads = parseAttendees(attendees ?? null)
  if (heads == null || !Number.isFinite(net)) return null
  return net / heads
}

export function isPaddleProduct(product: Product): boolean {
  const name = product.productName.toLowerCase()
  if (/\bpaddles?\b/.test(name)) return true
  return product.portions.some((p) => /\bpaddles?\b/.test((p.portion || '').toLowerCase()))
}

/** Shot classification takes precedence over Spirits for doubles %. */
export function isShotProduct(product: Product): boolean {
  if (isPaddleProduct(product)) return false
  if (product.category === 'Shooters/Bombs') return true
  const sub = (product.subCategory || '').toLowerCase()
  if (sub === 'spirit shots' || sub === 'shooters' || sub === 'bomb') return true
  const name = product.productName || ''
  if (/\bshots?\b/i.test(name)) return true
  if (/olmeca/i.test(name) && /shot/i.test(name)) return true
  return false
}

export function doublesPct(product: Product): number | null {
  if (isShotProduct(product)) return null
  if (product.category !== 'Spirits') return null
  let doubles = 0
  let standards = 0
  let other = 0
  for (const p of product.portions) {
    const label = (p.portion || '').trim().toLowerCase()
    if (label === 'double') doubles += p.quantitySold
    else if (label === 'standard') standards += p.quantitySold
    else other += p.quantitySold
  }
  const pourBase = doubles + standards
  if (pourBase > 0) return doubles / pourBase
  const total = doubles + standards + other
  if (total <= 0) return null
  return doubles / total
}

function withShares(products: Product[], totalQty: number, totalNet: number): RankedProduct[] {
  let cum = 0
  return products.map((p, i) => {
    cum += p.netValueOfSales
    return {
      ...p,
      rank: i + 1,
      shareOfVolume: totalQty ? p.quantitySold / totalQty : 0,
      shareOfNet: totalNet ? p.netValueOfSales / totalNet : 0,
      cumulativeNetShare: totalNet ? cum / totalNet : 0,
      doublesPct: doublesPct(p),
    }
  })
}

function hasNetSales(p: Product): boolean {
  return p.netValueOfSales != null && p.netValueOfSales > 0
}

/** Soft drinks are excluded from volume leaderboards; other lines need net > 0. */
export function isVolumeEligible(p: Product): boolean {
  if (!hasNetSales(p)) return false
  if (p.category === 'Softs' || p.category.toLowerCase().includes('soft')) return false
  return true
}

export function topByVolume(data: SalesDataset, n = 15): RankedProduct[] {
  const sorted = [...data.products]
    .filter(isVolumeEligible)
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, n)
  return withShares(sorted, data.totals.quantitySold, data.totals.netValueOfSales)
}

export function topCocktails(
  products: Product[],
  n = 15,
  by: 'volume' | 'net' = 'volume',
): RankedProduct[] {
  const cocktails = products.filter(
    (p) =>
      p.category === 'Cocktails' ||
      p.category.toLowerCase().includes('cocktail') ||
      (p as Product & { isExampleCocktail?: boolean }).isExampleCocktail,
  )
  const eligible =
    by === 'volume' ? cocktails.filter(hasNetSales) : cocktails.filter(hasNetSales)
  const sorted = [...eligible]
    .sort((a, b) =>
      by === 'net' ? b.netValueOfSales - a.netValueOfSales : b.quantitySold - a.quantitySold,
    )
    .slice(0, n)
  const totalQty = cocktails.reduce((s, p) => s + p.quantitySold, 0)
  const totalNet = cocktails.reduce((s, p) => s + p.netValueOfSales, 0)
  return withShares(sorted, totalQty, totalNet)
}

export function topByRevenue(data: SalesDataset, n = 15): RankedProduct[] {
  const sorted = [...data.products]
    .filter(hasNetSales)
    .sort((a, b) => b.netValueOfSales - a.netValueOfSales)
    .slice(0, n)
  return withShares(sorted, data.totals.quantitySold, data.totals.netValueOfSales)
}

export function topFood(data: SalesDataset, n = 15, by: 'volume' | 'net' = 'volume'): RankedProduct[] {
  // Food Brunch lines belong in the brunch section only — keep them out of food top sellers.
  const food = data.products.filter(
    (p) =>
      hasNetSales(p) &&
      (p.division === 'Food' || p.category === 'Food Dishes' || p.category.toLowerCase().includes('food')) &&
      p.subCategory.toLowerCase() !== 'food brunch',
  )
  const sorted = [...food]
    .sort((a, b) => (by === 'net' ? b.netValueOfSales - a.netValueOfSales : b.quantitySold - a.quantitySold))
    .slice(0, n)
  return withShares(sorted, data.totals.quantitySold, data.totals.netValueOfSales)
}

export function shareOfList(
  items: Pick<Product, 'quantitySold' | 'netValueOfSales'>[],
  data: SalesDataset,
) {
  const vol = items.reduce((s, p) => s + p.quantitySold, 0)
  const net = items.reduce((s, p) => s + p.netValueOfSales, 0)
  return {
    volumeShare: data.totals.quantitySold ? vol / data.totals.quantitySold : 0,
    netShare: data.totals.netValueOfSales ? net / data.totals.netValueOfSales : 0,
  }
}

export function divisionShare(data: SalesDataset, name: string) {
  const d = data.divisions.find((x) => x.division === name)
  return { net: d?.netValueOfSales ?? 0, share: d?.shareOfNet ?? 0 }
}

function portionTotals(product: Product) {
  let doubles = 0
  let standards = 0
  let other = 0
  for (const p of product.portions) {
    const label = (p.portion || '').trim().toLowerCase()
    if (label === 'double') doubles += p.quantitySold
    else if (label === 'standard') standards += p.quantitySold
    else other += p.quantitySold
  }
  return { doubles, standards, other }
}

export type SpiritDoublesRow = {
  product: Product
  doublesPct: number | null
  doublesQty: number
  standardQty: number
  pourQty: number
}

export function spiritsDoublesReport(data: SalesDataset): {
  rows: SpiritDoublesRow[]
  overallDoublesPct: number | null
  overallDoublesQty: number
  overallStandardQty: number
  spiritsNet: number
} {
  const spirits = data.products.filter((p) => p.category === 'Spirits' && !isShotProduct(p))
  let overallDoubles = 0
  let overallStandards = 0
  let spiritsNet = 0
  const rows: SpiritDoublesRow[] = spirits.map((product) => {
    const { doubles, standards } = portionTotals(product)
    overallDoubles += doubles
    overallStandards += standards
    spiritsNet += product.netValueOfSales
    const pourQty = doubles + standards
    return {
      product,
      doublesPct: doublesPct(product),
      doublesQty: doubles,
      standardQty: standards,
      pourQty,
    }
  })
  rows.sort((a, b) => b.product.quantitySold - a.product.quantitySold)
  const pourBase = overallDoubles + overallStandards
  return {
    rows,
    overallDoublesPct: pourBase > 0 ? overallDoubles / pourBase : null,
    overallDoublesQty: overallDoubles,
    overallStandardQty: overallStandards,
    spiritsNet: Math.round(spiritsNet * 100) / 100,
  }
}

export type ShotSalesReport = {
  totalShots: number
  totalShotNet: number
  topShots: RankedProduct[]
  paddleShots: number
  paddleProducts: Product[]
}

export function shotSalesReport(data: SalesDataset, topN = 5): ShotSalesReport {
  const shots = data.products.filter(isShotProduct)
  const paddles = data.products.filter(isPaddleProduct)
  const totalShots = shots.reduce((s, p) => s + p.quantitySold, 0)
  const totalShotNet = shots.reduce((s, p) => s + p.netValueOfSales, 0)
  const paddleShots = paddles.reduce((s, p) => s + p.quantitySold, 0)
  const topShots = withShares(
    [...shots].sort((a, b) => b.quantitySold - a.quantitySold).slice(0, topN),
    data.totals.quantitySold,
    data.totals.netValueOfSales,
  )
  return {
    totalShots,
    totalShotNet: Math.round(totalShotNet * 100) / 100,
    topShots,
    paddleShots,
    paddleProducts: paddles,
  }
}

export type DoublesUpliftEstimate = {
  actualPct: number | null
  targetPct: number
  pourBase: number
  doublesQty: number
  standardQty: number
  avgDoubleNet: number | null
  avgStandardNet: number | null
  avgGap: number | null
  upgradesNeeded: number
  upliftNet: number
  reachable: boolean
}

export function estimateDoublesUplift(data: SalesDataset, targetPct: number): DoublesUpliftEstimate {
  const spirits = data.products.filter((p) => p.category === 'Spirits' && !isShotProduct(p))
  let doublesQty = 0
  let standardQty = 0
  let doubleNet = 0
  let standardNet = 0

  for (const product of spirits) {
    for (const p of product.portions) {
      const label = (p.portion || '').trim().toLowerCase()
      if (label === 'double') {
        doublesQty += p.quantitySold
        doubleNet += p.netValueOfSales
      } else if (label === 'standard') {
        standardQty += p.quantitySold
        standardNet += p.netValueOfSales
      }
    }
  }

  const pourBase = doublesQty + standardQty
  const actualPct = pourBase > 0 ? doublesQty / pourBase : null
  const avgDoubleNet = doublesQty > 0 ? doubleNet / doublesQty : null
  const avgStandardNet = standardQty > 0 ? standardNet / standardQty : null
  const avgGap =
    avgDoubleNet != null && avgStandardNet != null ? avgDoubleNet - avgStandardNet : null

  const clampedTarget = Math.min(1, Math.max(0, targetPct))
  const targetDoubles = clampedTarget * pourBase
  const upgradesNeeded =
    pourBase > 0 && avgGap != null ? Math.max(0, targetDoubles - doublesQty) : 0
  const cappedUpgrades = Math.min(upgradesNeeded, standardQty)
  const upliftNet = avgGap != null ? cappedUpgrades * avgGap : 0

  return {
    actualPct,
    targetPct: clampedTarget,
    pourBase,
    doublesQty,
    standardQty,
    avgDoubleNet,
    avgStandardNet,
    avgGap,
    upgradesNeeded: cappedUpgrades,
    upliftNet: Math.round(upliftNet * 100) / 100,
    reachable: pourBase > 0 && avgGap != null && avgGap > 0,
  }
}

export type WeekTrendPoint = {
  /** Short label e.g. "1–7 Jun" or "—" for empty slots */
  label: string
  date: string | null
  eventId: string | null
  isCurrent: boolean
  isPlaceholder: boolean
  doublesPct: number | null
  paddleShots: number | null
  /** Paddle unit share of wet volume (paddle SKU is £0 net in source). */
  paddlePctOfWet: number | null
  /** Paddle net ÷ wet net when paddle lines carry net; else null. */
  paddlePctOfWetNet: number | null
}

function emptyTrendPoint(): WeekTrendPoint {
  return {
    label: '—',
    date: null,
    eventId: null,
    isCurrent: false,
    isPlaceholder: true,
    doublesPct: null,
    paddleShots: null,
    paddlePctOfWet: null,
    paddlePctOfWetNet: null,
  }
}

/**
 * Build a trailing window of up to `lookback` weeks ending at `current`
 * (previous weeks + current). Missing history becomes placeholders.
 */
export function weekTrendWindow(
  allWeeks: StoredEvent[],
  currentId: string,
  lookback = 10,
): WeekTrendPoint[] {
  const sorted = [...allWeeks].sort((a, b) => a.date.localeCompare(b.date))
  const idx = sorted.findIndex((e) => e.id === currentId)
  const current = idx >= 0 ? sorted[idx] : sorted[sorted.length - 1]
  if (!current) {
    return Array.from({ length: lookback }, () => emptyTrendPoint())
  }

  const endIdx = idx >= 0 ? idx : sorted.length - 1
  const startIdx = Math.max(0, endIdx - (lookback - 1))
  const available = sorted.slice(startIdx, endIdx + 1)
  const missing = lookback - available.length
  const points: WeekTrendPoint[] = []

  for (let i = 0; i < missing; i++) {
    points.push(emptyTrendPoint())
  }

  for (const ev of available) {
    const doubles = spiritsDoublesReport(ev.dataset)
    const shots = shotSalesReport(ev.dataset, 5)
    const wet = divisionShare(ev.dataset, 'Wet')
    const wetQty =
      ev.dataset.divisions.find((d) => d.division === 'Wet')?.quantitySold ?? 0
    const paddleNet = shots.paddleProducts.reduce((s, p) => s + p.netValueOfSales, 0)
    points.push({
      label: shortWeekLabel(ev.name, ev.date),
      date: ev.date,
      eventId: ev.id,
      isCurrent: ev.id === current.id,
      isPlaceholder: false,
      doublesPct: doubles.overallDoublesPct,
      paddleShots: shots.paddleShots,
      paddlePctOfWet: wetQty > 0 ? shots.paddleShots / wetQty : null,
      paddlePctOfWetNet: wet.net > 0 && paddleNet > 0 ? paddleNet / wet.net : null,
    })
  }

  return points
}

export type WetCategoryWeekCell = {
  label: string
  date: string | null
  eventId: string | null
  isCurrent: boolean
  isPlaceholder: boolean
  /** category → share of week total net sales (0–1; null when placeholder) */
  byCategory: Record<string, number | null>
  weekNet: number | null
}

export type WetCategoryTrend = {
  categories: string[]
  weeks: WetCategoryWeekCell[]
}

/** Wet category share of total week sales over a trailing lookback window. */
export function wetCategoryTrendWindow(
  allWeeks: StoredEvent[],
  currentId: string,
  lookback = 10,
): WetCategoryTrend {
  const sorted = [...allWeeks].sort((a, b) => a.date.localeCompare(b.date))
  const idx = sorted.findIndex((e) => e.id === currentId)
  const current = idx >= 0 ? sorted[idx] : sorted[sorted.length - 1]
  if (!current) {
    return {
      categories: [],
      weeks: Array.from({ length: lookback }, () => ({
        label: '—',
        date: null,
        eventId: null,
        isCurrent: false,
        isPlaceholder: true,
        byCategory: {},
        weekNet: null,
      })),
    }
  }

  const endIdx = idx >= 0 ? idx : sorted.length - 1
  const startIdx = Math.max(0, endIdx - (lookback - 1))
  const available = sorted.slice(startIdx, endIdx + 1)
  const missing = lookback - available.length

  const categoryTotals = new Map<string, number>()
  for (const ev of available) {
    for (const p of ev.dataset.products) {
      if (p.division !== 'Wet') continue
      categoryTotals.set(
        p.category,
        (categoryTotals.get(p.category) || 0) + p.netValueOfSales,
      )
    }
  }
  const categories = [...categoryTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)

  const weeks: WetCategoryWeekCell[] = []
  for (let i = 0; i < missing; i++) {
    weeks.push({
      label: '—',
      date: null,
      eventId: null,
      isCurrent: false,
      isPlaceholder: true,
      byCategory: Object.fromEntries(categories.map((c) => [c, null])),
      weekNet: null,
    })
  }

  for (const ev of available) {
    const nets = new Map<string, number>()
    for (const p of ev.dataset.products) {
      if (p.division !== 'Wet') continue
      nets.set(p.category, (nets.get(p.category) || 0) + p.netValueOfSales)
    }
    const weekNet = ev.dataset.totals.netValueOfSales
    weeks.push({
      label: shortWeekLabel(ev.name, ev.date),
      date: ev.date,
      eventId: ev.id,
      isCurrent: ev.id === current.id,
      isPlaceholder: false,
      byCategory: Object.fromEntries(
        categories.map((c) => {
          const net = nets.get(c) || 0
          return [c, weekNet > 0 ? net / weekNet : 0]
        }),
      ),
      weekNet,
    })
  }

  return { categories, weeks }
}

/** First non-null vs last non-null share delta (percentage points) for a category row. */
export function wetCategoryDelta(
  weeks: WetCategoryWeekCell[],
  category: string,
): { from: number | null; to: number | null; delta: number | null; deltaPct: number | null } {
  const vals = weeks
    .filter((w) => !w.isPlaceholder)
    .map((w) => w.byCategory[category])
    .filter((v): v is number => v != null)
  if (vals.length < 2) {
    const only = vals[0] ?? null
    return { from: only, to: only, delta: null, deltaPct: null }
  }
  const from = vals[0]
  const to = vals[vals.length - 1]
  const delta = to - from
  const deltaPct = from !== 0 ? delta / from : null
  return { from, to, delta, deltaPct }
}

export type CocktailTrendWeekCell = {
  label: string
  date: string | null
  eventId: string | null
  isCurrent: boolean
  isPlaceholder: boolean
  /** cocktail name → quantity sold (null when placeholder) */
  byName: Record<string, number | null>
}

export type CocktailTop10Trend = {
  names: string[]
  weeks: CocktailTrendWeekCell[]
}

function cocktailQtyByName(products: Product[] | undefined): Map<string, number> {
  const map = new Map<string, number>()
  if (!products?.length) return map
  for (const p of products) {
    if (!hasNetSales(p)) continue
    const isCocktail =
      p.category === 'Cocktails' ||
      p.category.toLowerCase().includes('cocktail') ||
      (p as Product & { isExampleCocktail?: boolean }).isExampleCocktail
    if (!isCocktail) continue
    map.set(p.productName, (map.get(p.productName) || 0) + p.quantitySold)
  }
  return map
}

/**
 * Trailing lookback of cocktail quantity. Top N ranked by total sold across
 * the window (most popular first). Empty slots for weeks not yet in the library.
 */
export function cocktailTop10TrendWindow(
  allWeeks: StoredEvent[],
  currentId: string,
  lookback = 10,
  topN = 10,
): CocktailTop10Trend {
  const sorted = [...allWeeks].sort((a, b) => a.date.localeCompare(b.date))
  const idx = sorted.findIndex((e) => e.id === currentId)
  const current = idx >= 0 ? sorted[idx] : sorted[sorted.length - 1]
  if (!current) {
    return {
      names: [],
      weeks: Array.from({ length: lookback }, () => ({
        label: '—',
        date: null,
        eventId: null,
        isCurrent: false,
        isPlaceholder: true,
        byName: {},
      })),
    }
  }

  const endIdx = idx >= 0 ? idx : sorted.length - 1
  const startIdx = Math.max(0, endIdx - (lookback - 1))
  const available = sorted.slice(startIdx, endIdx + 1)
  const missing = lookback - available.length

  const totals = new Map<string, number>()
  const weekMaps = available.map((ev) => cocktailQtyByName(ev.exampleCocktails))
  for (const map of weekMaps) {
    for (const [name, qty] of map) {
      totals.set(name, (totals.get(name) || 0) + qty)
    }
  }
  const names = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topN)
    .map(([name]) => name)

  const weeks: CocktailTrendWeekCell[] = []
  for (let i = 0; i < missing; i++) {
    weeks.push({
      label: '—',
      date: null,
      eventId: null,
      isCurrent: false,
      isPlaceholder: true,
      byName: Object.fromEntries(names.map((n) => [n, null])),
    })
  }

  for (let wi = 0; wi < available.length; wi++) {
    const ev = available[wi]
    const map = weekMaps[wi]
    weeks.push({
      label: shortWeekLabel(ev.name, ev.date),
      date: ev.date,
      eventId: ev.id,
      isCurrent: ev.id === current.id,
      isPlaceholder: false,
      byName: Object.fromEntries(names.map((n) => [n, map.get(n) ?? 0])),
    })
  }

  return { names, weeks }
}

/** Sum of quantity sold across non-placeholder weeks for a cocktail. */
export function cocktailTrendTotalQty(
  weeks: CocktailTrendWeekCell[],
  name: string,
): number {
  let sum = 0
  for (const w of weeks) {
    if (w.isPlaceholder) continue
    const v = w.byName[name]
    if (v != null) sum += v
  }
  return sum
}

/** Qty delta first→last available week for a cocktail row. */
export function cocktailTrendDelta(
  weeks: CocktailTrendWeekCell[],
  name: string,
): { from: number | null; to: number | null; delta: number | null; deltaPct: number | null } {
  const vals = weeks
    .filter((w) => !w.isPlaceholder)
    .map((w) => w.byName[name])
    .filter((v): v is number => v != null)
  if (vals.length < 2) {
    const only = vals[0] ?? null
    return { from: only, to: only, delta: null, deltaPct: null }
  }
  const from = vals[0]
  const to = vals[vals.length - 1]
  const delta = to - from
  const deltaPct = from !== 0 ? delta / from : null
  return { from, to, delta, deltaPct }
}

export type BrunchTrendMetricKey = 'peopleBooked' | 'avgDrinksPerPerson' | 'totalRevenue'

export type BrunchTrendWeekCell = {
  label: string
  date: string | null
  eventId: string | null
  isCurrent: boolean
  isPlaceholder: boolean
  peopleBooked: number | null
  avgDrinksPerPerson: number | null
  totalRevenue: number | null
}

export type BrunchTrend = {
  weeks: BrunchTrendWeekCell[]
}

/**
 * Trailing brunch KPI window (people booked, avg drink/person, total revenue).
 * Uses each week's `brunchMetrics` when present.
 */
export function brunchTrendWindow(
  allWeeks: StoredEvent[],
  currentId: string,
  lookback = 10,
): BrunchTrend {
  const sorted = [...allWeeks].sort((a, b) => a.date.localeCompare(b.date))
  const idx = sorted.findIndex((e) => e.id === currentId)
  const current = idx >= 0 ? sorted[idx] : sorted[sorted.length - 1]
  if (!current) {
    return {
      weeks: Array.from({ length: lookback }, () => ({
        label: '—',
        date: null,
        eventId: null,
        isCurrent: false,
        isPlaceholder: true,
        peopleBooked: null,
        avgDrinksPerPerson: null,
        totalRevenue: null,
      })),
    }
  }

  const endIdx = idx >= 0 ? idx : sorted.length - 1
  const startIdx = Math.max(0, endIdx - (lookback - 1))
  const available = sorted.slice(startIdx, endIdx + 1)
  const missing = lookback - available.length
  const weeks: BrunchTrendWeekCell[] = []

  for (let i = 0; i < missing; i++) {
    weeks.push({
      label: '—',
      date: null,
      eventId: null,
      isCurrent: false,
      isPlaceholder: true,
      peopleBooked: null,
      avgDrinksPerPerson: null,
      totalRevenue: null,
    })
  }

  for (const ev of available) {
    const m = ev.brunchMetrics
    weeks.push({
      label: shortWeekLabel(ev.name, ev.date),
      date: ev.date,
      eventId: ev.id,
      isCurrent: ev.id === current.id,
      isPlaceholder: false,
      peopleBooked: m?.peopleBooked ?? null,
      avgDrinksPerPerson: m?.avgDrinksPerPerson ?? null,
      totalRevenue: m?.totalRevenue ?? null,
    })
  }

  return { weeks }
}

export function brunchTrendDelta(
  weeks: BrunchTrendWeekCell[],
  key: BrunchTrendMetricKey,
): { from: number | null; to: number | null; delta: number | null; deltaPct: number | null } {
  const vals = weeks
    .filter((w) => !w.isPlaceholder)
    .map((w) => w[key])
    .filter((v): v is number => v != null)
  if (vals.length < 2) {
    const only = vals[0] ?? null
    return { from: only, to: only, delta: null, deltaPct: null }
  }
  const from = vals[0]
  const to = vals[vals.length - 1]
  const delta = to - from
  const deltaPct = from !== 0 ? delta / from : null
  return { from, to, delta, deltaPct }
}

function shortWeekLabel(name: string, date: string): string {
  const m = name.match(/(\d{1,2})\s*[–-]\s*(\d{1,2})\s+(\w+)/)
  if (m) return `${m[1]}–${m[2]} ${m[3].slice(0, 3)}`
  if (date) {
    const d = new Date(`${date}T12:00:00`)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    }
  }
  return name.slice(0, 12)
}
