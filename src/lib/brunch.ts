import type { Product } from '../types'

export type BrunchRow = {
  division: string
  category: string
  subCategory: string
  productName: string
  portion: string
  quantitySold: number
}

/** Fallback £ net / unit for brunch-only SKUs not in the weekly product library. */
const BRUNCH_UNIT_NET_FALLBACK: Record<string, number> = {
  'buffalo strips': 8.13,
  'oriental strips': 11.98,
  'jackfruit box': 10,
  'na pornstar mart': 9.8,
  'non-alc pina col': 7.62,
  'aperol jug': 43.32,
  'gin fizz jug': 36.04,
  'pornstar jug': 39.2,
  'summer fizz': 36.04,
}

function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function lookupUnitNet(
  productName: string,
  pools: Product[],
): number | null {
  const n = normName(productName)
  for (const p of pools) {
    const pn = normName(p.productName)
    if (pn === n || pn.startsWith(n) || n.startsWith(pn)) {
      if (p.avgNetPerUnit > 0) return p.avgNetPerUnit
    }
    if (n.length >= 8 && pn.slice(0, 10) === n.slice(0, 10) && p.avgNetPerUnit > 0) {
      return p.avgNetPerUnit
    }
  }
  const fallback = BRUNCH_UNIT_NET_FALLBACK[n]
  return fallback != null ? fallback : null
}

export function brunchFoodRows(rows: BrunchRow[] = []): BrunchRow[] {
  return rows.filter(
    (r) => r.category === 'Food Dishes' && r.subCategory === 'Food Brunch',
  )
}

export function brunchPeopleBooked(rows: BrunchRow[] = []): number {
  return brunchFoodRows(rows).reduce((s, r) => s + r.quantitySold, 0)
}

export function rankBrunchFood(rows: BrunchRow[] = []) {
  return [...brunchFoodRows(rows)].sort((a, b) => b.quantitySold - a.quantitySold)
}

/**
 * Current extraction rule:
 * - include rows from brunch report where division is Wet
 * - ignore subtotal/blank rows (already removed at parse stage)
 */
export function rankBrunchDrinks(rows: BrunchRow[] = []) {
  return [...rows]
    .filter((r) => r.division === 'Wet')
    .sort((a, b) => b.quantitySold - a.quantitySold)
}

/** Jugs count as 4 drinks each; other brunch drink lines count as 1. */
export function isBrunchJug(row: BrunchRow): boolean {
  return /\bjug\b/i.test(row.productName)
}

export function brunchDrinkUnits(rows: BrunchRow[] = []): number {
  return rankBrunchDrinks(rows).reduce((s, r) => {
    const perSale = isBrunchJug(r) ? 4 : 1
    return s + r.quantitySold * perSale
  }, 0)
}

/** overall drinks total ÷ people booked (jugs = 4 drinks each). */
export function brunchAvgDrinksPerPerson(rows: BrunchRow[] = []): number | null {
  const people = brunchPeopleBooked(rows)
  if (!people) return null
  return brunchDrinkUnits(rows) / people
}

export type BrunchRevenueBreakdown = {
  foodNet: number
  wetNet: number
  foodQty: number
  wetQty: number
}

/**
 * Brunch food vs wet revenue totals.
 * Unit net is taken from the selected week (+ cocktail examples), with
 * menu fallbacks for brunch-only SKUs missing from the library.
 */
export function brunchRevenueBreakdown(
  weekProducts: Product[],
  exampleCocktails: Product[] = [],
  brunchRows: BrunchRow[] = [],
): BrunchRevenueBreakdown {
  const pools = [...weekProducts, ...exampleCocktails]
  let foodNet = 0
  let wetNet = 0
  let foodQty = 0
  let wetQty = 0

  for (const row of brunchFoodRows(brunchRows)) {
    foodQty += row.quantitySold
    const unit = lookupUnitNet(row.productName, pools)
    if (unit != null) foodNet += unit * row.quantitySold
  }
  for (const row of rankBrunchDrinks(brunchRows)) {
    wetQty += row.quantitySold
    const unit = lookupUnitNet(row.productName, pools)
    if (unit != null) wetNet += unit * row.quantitySold
  }

  return {
    foodNet: Math.round(foodNet * 100) / 100,
    wetNet: Math.round(wetNet * 100) / 100,
    foodQty,
    wetQty,
  }
}

export function cocktailCategoryPctVsWeek(exampleCocktails: Product[], weekNet: number): number {
  if (!weekNet) return 0
  const cocktailNet = exampleCocktails.reduce((s, p) => s + (p.netValueOfSales || 0), 0)
  return cocktailNet / weekNet
}

export function cocktailNetTotal(exampleCocktails: Product[]): number {
  return Math.round(
    exampleCocktails.reduce((s, p) => s + (p.netValueOfSales || 0), 0) * 100,
  ) / 100
}
