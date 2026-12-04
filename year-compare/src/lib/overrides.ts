import type { SalesDataset } from '../types'
import { buildRollups } from './productMix'

const BUZZBALLZ = /buzz\s*-?balls?z?/i

/** Reporting-time recategorisation; the uploaded figures themselves are never altered. */
export function applyCategoryOverrides(data: SalesDataset): SalesDataset {
  if (!data.products.some((p) => BUZZBALLZ.test(p.productName))) return data
  const products = data.products.map((p) =>
    BUZZBALLZ.test(p.productName) ? { ...p, category: 'Cocktails' } : p,
  )
  const { categories, divisions } = buildRollups(products)
  return { ...data, products, categories, divisions }
}
