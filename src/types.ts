export type Portion = {
  portion: string
  quantitySold: number
  netValueOfSales: number
}

export type Product = {
  id: string
  productName: string
  division: string
  category: string
  subCategory: string
  quantitySold: number
  netValueOfSales: number
  grossSales: number
  discount: number
  valueOfSales: number
  tax: number
  promotion: number
  portions: Portion[]
  avgNetPerUnit: number
}

export type CategoryRollup = {
  category: string
  quantitySold: number
  netValueOfSales: number
  productCount: number
  shareOfNet: number
  shareOfVolume: number
}

export type DivisionRollup = {
  division: string
  quantitySold: number
  netValueOfSales: number
  productCount: number
  shareOfNet: number
  shareOfVolume: number
}

export type EventMeta = {
  title: string
  area: string
  manager: string
  site: string
  dateSelection: string
  eventId: string
  eventName: string
  eventDate: string
  /** Optional; omit or leave blank in public sample seeds. */
  sourceFile?: string
  weather?: string
}

export type SalesDataset = {
  event: EventMeta
  totals: {
    productCount: number
    lineItemCount: number
    quantitySold: number
    netValueOfSales: number
    grossSales: number
    discount: number
  }
  products: Product[]
  categories: CategoryRollup[]
  divisions: DivisionRollup[]
}

export type HourlyDivisionRow = {
  divisionName: string
  values: number[]
}

export type HourlyAreaBlock = {
  areaName: string
  divisions: HourlyDivisionRow[]
}

export type HourlySalesReport = {
  measure: string
  isTemplate: boolean
  note?: string
  hours: string[]
  areas: HourlyAreaBlock[]
}

/** Per-week brunch KPI snapshot for trailing trackers. */
export type BrunchWeekMetrics = {
  peopleBooked: number
  avgDrinksPerPerson: number | null
  totalRevenue: number
}

export type StoredEvent = {
  id: string
  name: string
  date: string
  weather: string
  /** Headcount for the week; null/undefined when unknown. */
  attendees?: number | null
  savedAt: string
  dataset: SalesDataset
  hourlySales: HourlySalesReport
  /**
   * Example cocktail SKUs (venue does not sell cocktails yet —
   * attached for report layout / future weeks).
   */
  exampleCocktails?: Product[]
  /** Optional brunch KPIs for this week (people / avg drinks / total revenue). */
  brunchMetrics?: BrunchWeekMetrics
  /** Parsed brunch export rows for this week (empty when not uploaded). */
  brunchRows?: Array<{
    division: string
    category: string
    subCategory: string
    productName: string
    portion: string
    quantitySold: number
  }>
  sourceFiles?: {
    productSales?: string
    hourly?: string
    brunch?: string
    cocktails?: string
  }
}

export type RankedProduct = Product & {
  rank: number
  shareOfVolume: number
  shareOfNet: number
  cumulativeNetShare: number
  doublesPct: number | null
}
