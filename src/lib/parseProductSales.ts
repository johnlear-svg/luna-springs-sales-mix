import * as XLSX from 'xlsx'
import type { CategoryRollup, DivisionRollup, EventMeta, Portion, Product, SalesDataset } from '../types'

type Line = {
  division: string
  category: string
  subCategory: string
  productName: string
  portion: string
  quantitySold: number
  valueOfSales: number
  netValueOfSales: number
  grossSales: number
  discount: number
  promotion: number
  tax: number
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v.replace(/,/g, '').replace(/£/g, '').trim())
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

function str(v: unknown): string {
  if (v == null) return ''
  return String(v).trim()
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'product'
  )
}

function parseMetaFromSheet(rows: unknown[][]): Partial<EventMeta> {
  const meta: Partial<EventMeta> = {}
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const cell = str(rows[i]?.[0])
    if (!cell) continue
    const lower = cell.toLowerCase()
    if (lower.startsWith('product sales')) meta.title = cell
    else if (lower.startsWith('area')) meta.area = cell.split(':').slice(1).join(':').trim()
    else if (lower.startsWith('manager')) meta.manager = cell.split(':').slice(1).join(':').trim()
    else if (lower.startsWith('site')) meta.site = cell.split(':').slice(1).join(':').trim()
    else if (lower.startsWith('date selection')) {
      const range = cell.split(':').slice(1).join(':').trim()
      meta.dateSelection = range
      const first = range.split('-')[0]?.trim()
      if (first) {
        const m = first.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
        if (m) {
          const [, dd, mm, yyyy] = m
          meta.eventDate = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
        }
      }
    }
  }
  return meta
}

function findHeaderRow(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const row = rows[i] || []
    const joined = row.map(str).join('|').toLowerCase()
    if (joined.includes('product name') && joined.includes('quantity sold') && joined.includes('net value')) {
      return i
    }
  }
  throw new Error('Could not find product sales header row')
}

function colIndex(headers: string[], ...candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase())
  for (const c of candidates) {
    const i = lower.indexOf(c.toLowerCase())
    if (i >= 0) return i
  }
  return -1
}

function isSummaryRow(productName: string, division: string): boolean {
  const n = productName.toLowerCase()
  const d = division.toLowerCase()
  if (!productName && !division) return true
  if (/^sub.?total$/i.test(productName) || /^sub.?cat/i.test(productName)) return true
  if (/^total$/i.test(productName) || /^total$/i.test(d)) return true
  if (/sub.?total/i.test(n) || /sub.?cat/i.test(n)) return true
  return false
}

function parseLines(rows: unknown[][], headerIdx: number): Line[] {
  const headers = (rows[headerIdx] || []).map(str)
  let start = headerIdx + 1
  if (rows[start] && str(rows[start][colIndex(headers, 'Product Name')]).toLowerCase() === 'product name') {
    start += 1
  }

  const iDiv = colIndex(headers, 'Product Division')
  const iCat = colIndex(headers, 'Category')
  const iSub = colIndex(headers, 'Sub Category')
  const iName = colIndex(headers, 'Product Name')
  const iPortion = colIndex(headers, 'Portion')
  const iQty = colIndex(headers, 'Quantity Sold')
  const iValue = colIndex(headers, 'Value of Sales')
  const iNet = colIndex(headers, 'Net Value of Sales')
  const iGross = colIndex(headers, 'Gross Sales')
  const iDisc = colIndex(headers, 'Discount')
  const iPromo = colIndex(headers, 'Promotion')
  const iTax = colIndex(headers, 'Tax')

  if (iName < 0 || iQty < 0 || iNet < 0) {
    throw new Error('Missing required columns: Product Name, Quantity Sold, Net Value of Sales')
  }

  const lines: Line[] = []
  for (let r = start; r < rows.length; r++) {
    const row = rows[r] || []
    const productName = str(row[iName])
    const division = str(row[iDiv])
    if (isSummaryRow(productName, division)) continue
    if (!productName) continue
    if (!division) continue

    lines.push({
      division,
      category: str(row[iCat]) || 'Uncategorised',
      subCategory: str(row[iSub]),
      productName,
      portion: str(row[iPortion]) || 'Standard',
      quantitySold: num(row[iQty]),
      valueOfSales: num(row[iValue]),
      netValueOfSales: num(row[iNet]),
      grossSales: num(row[iGross]),
      discount: num(row[iDisc]),
      promotion: num(row[iPromo]),
      tax: num(row[iTax]),
    })
  }
  return lines
}

function aggregateProducts(lines: Line[]): Product[] {
  const map = new Map<string, Product>()
  for (const line of lines) {
    const id = slugify(line.productName)
    let product = map.get(id)
    if (!product) {
      product = {
        id,
        productName: line.productName,
        division: line.division,
        category: line.category,
        subCategory: line.subCategory,
        quantitySold: 0,
        netValueOfSales: 0,
        grossSales: 0,
        discount: 0,
        valueOfSales: 0,
        tax: 0,
        promotion: 0,
        portions: [],
        avgNetPerUnit: 0,
      }
      map.set(id, product)
    }
    product.quantitySold += line.quantitySold
    product.netValueOfSales += line.netValueOfSales
    product.grossSales += line.grossSales
    product.discount += line.discount
    product.valueOfSales += line.valueOfSales
    product.tax += line.tax
    product.promotion += line.promotion

    const existing = product.portions.find((p) => p.portion === line.portion)
    if (existing) {
      existing.quantitySold += line.quantitySold
      existing.netValueOfSales += line.netValueOfSales
    } else {
      product.portions.push({
        portion: line.portion,
        quantitySold: line.quantitySold,
        netValueOfSales: line.netValueOfSales,
      } satisfies Portion)
    }
  }

  return [...map.values()].map((p) => ({
    ...p,
    netValueOfSales: Math.round(p.netValueOfSales * 100) / 100,
    grossSales: Math.round(p.grossSales * 100) / 100,
    discount: Math.round(p.discount * 100) / 100,
    valueOfSales: Math.round(p.valueOfSales * 100) / 100,
    tax: Math.round(p.tax * 100) / 100,
    promotion: Math.round(p.promotion * 100) / 100,
    portions: p.portions.map((por) => ({
      ...por,
      netValueOfSales: Math.round(por.netValueOfSales * 100) / 100,
    })),
    avgNetPerUnit: p.quantitySold ? Math.round((p.netValueOfSales / p.quantitySold) * 100) / 100 : 0,
  }))
}

export function buildRollups(products: Product[]): {
  categories: CategoryRollup[]
  divisions: DivisionRollup[]
  totals: SalesDataset['totals']
} {
  const totalQty = products.reduce((s, p) => s + p.quantitySold, 0)
  const totalNet = products.reduce((s, p) => s + p.netValueOfSales, 0)
  const totalGross = products.reduce((s, p) => s + p.grossSales, 0)
  const totalDisc = products.reduce((s, p) => s + p.discount, 0)
  const lineItemCount = products.reduce((s, p) => s + p.portions.length, 0)

  const catMap = new Map<string, CategoryRollup>()
  const divMap = new Map<string, DivisionRollup>()
  for (const p of products) {
    const cat = catMap.get(p.category) || {
      category: p.category,
      quantitySold: 0,
      netValueOfSales: 0,
      productCount: 0,
      shareOfNet: 0,
      shareOfVolume: 0,
    }
    cat.quantitySold += p.quantitySold
    cat.netValueOfSales += p.netValueOfSales
    cat.productCount += 1
    catMap.set(p.category, cat)

    const div = divMap.get(p.division) || {
      division: p.division,
      quantitySold: 0,
      netValueOfSales: 0,
      productCount: 0,
      shareOfNet: 0,
      shareOfVolume: 0,
    }
    div.quantitySold += p.quantitySold
    div.netValueOfSales += p.netValueOfSales
    div.productCount += 1
    divMap.set(p.division, div)
  }

  const categories = [...catMap.values()]
    .map((c) => ({
      ...c,
      netValueOfSales: Math.round(c.netValueOfSales * 100) / 100,
      shareOfNet: totalNet ? c.netValueOfSales / totalNet : 0,
      shareOfVolume: totalQty ? c.quantitySold / totalQty : 0,
    }))
    .sort((a, b) => b.netValueOfSales - a.netValueOfSales)

  const divisions = [...divMap.values()]
    .map((d) => ({
      ...d,
      netValueOfSales: Math.round(d.netValueOfSales * 100) / 100,
      shareOfNet: totalNet ? d.netValueOfSales / totalNet : 0,
      shareOfVolume: totalQty ? d.quantitySold / totalQty : 0,
    }))
    .sort((a, b) => b.netValueOfSales - a.netValueOfSales)

  return {
    categories,
    divisions,
    totals: {
      productCount: products.length,
      lineItemCount,
      quantitySold: totalQty,
      netValueOfSales: Math.round(totalNet * 100) / 100,
      grossSales: Math.round(totalGross * 100) / 100,
      discount: Math.round(totalDisc * 100) / 100,
    },
  }
}

export type ProductSalesParseOptions = {
  sourceFile: string
  eventName?: string
  eventDate?: string
  weather?: string
  eventId?: string
}

function rowsFromWorkbook(data: ArrayBuffer): unknown[][] {
  const workbook = XLSX.read(data, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('Workbook has no sheets')
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    defval: null,
    raw: true,
  }) as unknown[][]
}

function rowsFromCsvText(text: string): unknown[][] {
  const workbook = XLSX.read(text, { type: 'string', FS: ',', raw: false })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('CSV has no sheets')
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    defval: null,
    raw: false,
  }) as unknown[][]
}

function datasetFromRows(rows: unknown[][], options: ProductSalesParseOptions): SalesDataset {
  if (!rows.length) throw new Error('Spreadsheet is empty')
  const sheetMeta = parseMetaFromSheet(rows)
  const headerIdx = findHeaderRow(rows)
  const lines = parseLines(rows, headerIdx)
  if (!lines.length) throw new Error('No product sales rows found')

  const products = aggregateProducts(lines)
  const { categories, divisions, totals } = buildRollups(products)

  const eventId = options.eventId || `event-${Date.now().toString(36)}`
  const eventName =
    options.eventName ||
    [sheetMeta.site, sheetMeta.area].filter(Boolean).join(' · ') ||
    'Imported event'
  const eventDate = options.eventDate || sheetMeta.eventDate || new Date().toISOString().slice(0, 10)

  const event: EventMeta = {
    title: sheetMeta.title || 'Product Sales',
    area: sheetMeta.area || '',
    manager: sheetMeta.manager || '',
    site: sheetMeta.site || '',
    dateSelection: sheetMeta.dateSelection || eventDate,
    eventId,
    eventName,
    eventDate,
    sourceFile: options.sourceFile,
    weather: options.weather || '',
  }

  return { event, totals, products, categories, divisions }
}

export function parseProductSalesWorkbook(
  data: ArrayBuffer,
  options: ProductSalesParseOptions,
): SalesDataset {
  return datasetFromRows(rowsFromWorkbook(data), options)
}

export function parseProductSalesCsv(
  text: string,
  options: ProductSalesParseOptions,
): SalesDataset {
  return datasetFromRows(rowsFromCsvText(text), options)
}

export async function parseProductSalesFile(
  file: File,
  options: Omit<ProductSalesParseOptions, 'sourceFile'> = {},
): Promise<SalesDataset> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv') || file.type.includes('csv') || file.type === 'text/plain') {
    const text = await file.text()
    return parseProductSalesCsv(text, { ...options, sourceFile: file.name })
  }
  const buffer = await file.arrayBuffer()
  return parseProductSalesWorkbook(buffer, { ...options, sourceFile: file.name })
}
