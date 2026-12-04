import type { Product } from '../types'

const sub = (p: Product) => p.subCategory.trim().toLowerCase()

/** Cocktail Sharers are the brunch jugs, including ones with no "jug" in the name. */
export const isBrunchJug = (p: Product) => /\bjug\b/i.test(p.productName) || sub(p) === 'cocktail sharers'

export type BrunchSummary = {
  foodItems: Product[]
  drinkItems: Product[]
  packages: Product[]
  /** Food Brunch items sold; one per guest, the same rule as the weekly report. */
  peopleBooked: number
  /** Brunch package tickets sold ("Brunch £29" etc.); a cross-check on covers. */
  packagesSold: number
  foodNet: number
  packageNet: number
  drinkUnits: number
  jugCount: number
  avgDrinksPerPerson: number | null
  triggerUnits: number
  triggerPerPerson: number | null
  avgPackageNet: number | null
}

const sum = (rows: Product[], f: (p: Product) => number) => rows.reduce((s, p) => s + f(p), 0)

/**
 * The exports have no time window, so brunch is rebuilt from the lines that identify it:
 * Food Brunch items, "Brunch £xx" package tickets (Wet Misc / Brunch Revenue) and the
 * Cocktail Sharers jugs, each counted as 4 drinks.
 */
export function summariseBrunch(products: Product[]): BrunchSummary {
  const foodItems = products
    .filter((p) => sub(p) === 'food brunch' && p.quantitySold > 0)
    .sort((a, b) => b.quantitySold - a.quantitySold)
  const packages = products
    .filter((p) => sub(p) === 'brunch revenue' && p.quantitySold > 0)
    .sort((a, b) => b.quantitySold - a.quantitySold)
  const drinkItems = products
    .filter((p) => sub(p) === 'cocktail sharers' && p.quantitySold > 0)
    .sort((a, b) => b.quantitySold - a.quantitySold)
  const triggers = products.filter((p) => /^brunch wet/i.test(p.productName))

  const peopleBooked = sum(foodItems, (p) => p.quantitySold)
  const drinkUnits = sum(drinkItems, (p) => p.quantitySold * (isBrunchJug(p) ? 4 : 1))
  const packagesSold = sum(packages, (p) => p.quantitySold)
  const packageNet = sum(packages, (p) => p.netValueOfSales)
  const triggerUnits = sum(triggers, (p) => p.quantitySold)
  return {
    foodItems,
    drinkItems,
    packages,
    peopleBooked,
    packagesSold,
    foodNet: sum(foodItems, (p) => p.netValueOfSales),
    packageNet,
    drinkUnits,
    jugCount: sum(drinkItems.filter(isBrunchJug), (p) => p.quantitySold),
    avgDrinksPerPerson: peopleBooked ? drinkUnits / peopleBooked : null,
    triggerUnits,
    triggerPerPerson: peopleBooked && triggerUnits ? triggerUnits / peopleBooked : null,
    avgPackageNet: packagesSold ? packageNet / packagesSold : null,
  }
}
