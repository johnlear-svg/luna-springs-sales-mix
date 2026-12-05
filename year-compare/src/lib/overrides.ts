import type { SalesDataset } from '../types'
import { buildRollups } from './productMix'

const BUZZBALLZ = /buzz\s*-?balls?z?/i
/** Hooch RTDs land in Beer/Cider on the POS export; report them with cocktails. */
const HOOCH = /\bhooch\b/i

function moveToCocktails(name: string): boolean {
  return BUZZBALLZ.test(name) || HOOCH.test(name)
}

/** Reporting-time recategorisation; the uploaded figures themselves are never altered. */
export function applyCategoryOverrides(data: SalesDataset): SalesDataset {
  if (!data.products.some((p) => moveToCocktails(p.productName))) return data
  const products = data.products.map((p) =>
    moveToCocktails(p.productName) ? { ...p, category: 'Cocktails' } : p,
  )
  const { categories, divisions } = buildRollups(products)
  return { ...data, products, categories, divisions }
}
