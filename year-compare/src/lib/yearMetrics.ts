import type { Product, SalesDataset } from '../types'
import {
  divisionShare,
  shareOfList,
  shotSalesReport,
  spiritsDoublesReport,
  topByRevenue,
  topByVolume,
  topCocktails,
  topFood,
} from './analytics'
import { summariseBrunch } from './brunch'

const isNonProductLine = (p: Product) =>
  p.division === 'Door' || p.subCategory.toLowerCase() === 'trigger buttons'

const isCocktail = (p: Product) => p.category.toLowerCase().includes('cocktail')

export type WetCategoryShare = { category: string; net: number; share: number }

export function computeMetrics(data: SalesDataset) {
  // Leaderboards rank real sellable lines only; totals stay whole so shares are of total sales.
  const board: SalesDataset = { ...data, products: data.products.filter((p) => !isNonProductLine(p)) }
  const net = data.totals.netValueOfSales
  const wet = divisionShare(data, 'Wet')
  const food = divisionShare(data, 'Food')
  const door = divisionShare(data, 'Door')
  const doubles = spiritsDoublesReport(data)
  const shots = shotSalesReport(data, 5)
  const cocktailProducts = data.products.filter(isCocktail)
  const cocktailNet = cocktailProducts.reduce((s, p) => s + p.netValueOfSales, 0)
  const topVol = topByVolume(board, 15)
  const topRev = topByRevenue(board, 15)

  const wetCategories: WetCategoryShare[] = []
  const wetMap = new Map<string, number>()
  for (const p of data.products) {
    if (p.division === 'Wet') wetMap.set(p.category, (wetMap.get(p.category) ?? 0) + p.netValueOfSales)
  }
  for (const [category, n] of wetMap) wetCategories.push({ category, net: n, share: net ? n / net : 0 })

  return {
    data,
    net,
    netExDoor: net - door.net,
    doorNet: door.net,
    units: data.totals.quantitySold,
    wet,
    food,
    doubles,
    shots,
    shotPctOfWet: wet.net ? shots.totalShotNet / wet.net : 0,
    spiritsPctOfWet: wet.net ? doubles.spiritsNet / wet.net : 0,
    cocktailNet,
    cocktailPctOfWet: wet.net ? cocktailNet / wet.net : 0,
    topVol,
    topRev,
    volShare: shareOfList(topVol, data),
    revShare: shareOfList(topRev, data),
    topFood: topFood(board, 15, 'volume'),
    cocktailVol: topCocktails(cocktailProducts, 15, 'volume'),
    cocktailRev: topCocktails(cocktailProducts, 15, 'net'),
    wetCategories,
    brunch: summariseBrunch(data.products),
  }
}

export type YearMetrics = ReturnType<typeof computeMetrics>
