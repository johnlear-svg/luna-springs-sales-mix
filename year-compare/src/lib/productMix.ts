import type {
  CategoryRollup,
  DivisionRollup,
  EventMeta,
  Portion,
  Product,
  SalesDataset,
} from '../types'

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

export type ParsedProductMix = {
  dataset: SalesDataset
  /** Grand totals taken from the file's own "Total" row, when present. */
  controlNet: number | null
  controlQty: number | null
  lineCount: number
}

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF, BOM. */
export function parseCsvRows(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += ch
      continue
    }
    if (ch === '"') inQuotes = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((c) => c.trim() !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((c) => c.trim() !== '')) rows.push(row)
  return rows
}

function num(v: string | undefined): number {
  if (!v) return 0
  const n = Number(v.replace(/[,£\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function col(headers: string[], ...names: string[]): number {
  const lower = headers.map((h) => h.trim().toLowerCase())
  for (const n of names) {
    const i = lower.indexOf(n.toLowerCase())
    if (i >= 0) return i
  }
  return -1
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function buildRollups(products: Product[]): {
  categories: CategoryRollup[]
  divisions: DivisionRollup[]
  totals: SalesDataset['totals']
} {
  const totalQty = products.reduce((s, p) => s + p.quantitySold, 0)
  const totalNet = products.reduce((s, p) => s + p.netValueOfSales, 0)
  const catMap = new Map<string, CategoryRollup>()
  const divMap = new Map<string, DivisionRollup>()
  for (const p of products) {
    const cat = catMap.get(p.category) ?? {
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
    const div = divMap.get(p.division) ?? {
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
  const finish = <T extends CategoryRollup | DivisionRollup>(rows: T[]): T[] =>
    rows
      .map((r) => ({
        ...r,
        netValueOfSales: round2(r.netValueOfSales),
        shareOfNet: totalNet ? r.netValueOfSales / totalNet : 0,
        shareOfVolume: totalQty ? r.quantitySold / totalQty : 0,
      }))
      .sort((a, b) => b.netValueOfSales - a.netValueOfSales)
  return {
    categories: finish([...catMap.values()]),
    divisions: finish([...divMap.values()]),
    totals: {
      productCount: products.length,
      lineItemCount: products.reduce((s, p) => s + p.portions.length, 0),
      quantitySold: totalQty,
      netValueOfSales: round2(totalNet),
      grossSales: round2(products.reduce((s, p) => s + p.grossSales, 0)),
      discount: round2(products.reduce((s, p) => s + p.discount, 0)),
    },
  }
}

function aggregate(lines: Line[]): Product[] {
  const map = new Map<string, Product>()
  for (const line of lines) {
    const key = [line.division, line.category, line.subCategory, line.productName].join('|')
    let p = map.get(key)
    if (!p) {
      p = {
        id: `p${map.size + 1}`,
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
      map.set(key, p)
    }
    p.quantitySold += line.quantitySold
    p.netValueOfSales += line.netValueOfSales
    p.grossSales += line.grossSales
    p.discount += line.discount
    p.valueOfSales += line.valueOfSales
    p.tax += line.tax
    p.promotion += line.promotion
    const existing = p.portions.find((x) => x.portion === line.portion)
    if (existing) {
      existing.quantitySold += line.quantitySold
      existing.netValueOfSales += line.netValueOfSales
    } else {
      p.portions.push({
        portion: line.portion,
        quantitySold: line.quantitySold,
        netValueOfSales: line.netValueOfSales,
      } satisfies Portion)
    }
  }
  return [...map.values()].map((p) => ({
    ...p,
    netValueOfSales: round2(p.netValueOfSales),
    grossSales: round2(p.grossSales),
    discount: round2(p.discount),
    valueOfSales: round2(p.valueOfSales),
    tax: round2(p.tax),
    promotion: round2(p.promotion),
    portions: p.portions.map((por) => ({ ...por, netValueOfSales: round2(por.netValueOfSales) })),
    avgNetPerUnit: p.quantitySold ? round2(p.netValueOfSales / p.quantitySold) : 0,
  }))
}

export function parseProductMixCsv(text: string, fileName: string, year: number): ParsedProductMix {
  const rows = parseCsvRows(text)
  const headerIdx = rows.findIndex((r) => {
    const j = r.join('|').toLowerCase()
    return j.includes('product name') && j.includes('quantity sold') && j.includes('net value')
  })
  if (headerIdx < 0) {
    throw new Error('This does not look like a Product Mix export (no Product Name / Quantity Sold / Net Value header).')
  }
  const h = rows[headerIdx]
  const iDiv = col(h, 'Product Division')
  const iCat = col(h, 'Category')
  const iSub = col(h, 'Sub Category')
  const iName = col(h, 'Product Name')
  const iPortion = col(h, 'Portion')
  const iQty = col(h, 'Quantity Sold')
  const iValue = col(h, 'Value of Sales')
  const iNet = col(h, 'Net Value of Sales')
  const iGross = col(h, 'Gross Sales')
  const iDisc = col(h, 'Discount')
  const iPromo = col(h, 'Promotion')
  const iTax = col(h, 'Tax')
  if (iName < 0 || iQty < 0 || iNet < 0 || iDiv < 0) {
    throw new Error('Missing required columns (Product Division, Product Name, Quantity Sold, Net Value of Sales).')
  }

  const lines: Line[] = []
  let controlNet: number | null = null
  let controlQty: number | null = null
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r]
    const division = (row[iDiv] ?? '').trim()
    const productName = (row[iName] ?? '').trim()
    if (division.toLowerCase() === 'total' && !productName) {
      controlNet = num(row[iNet])
      controlQty = num(row[iQty])
      continue
    }
    if (!division || !productName || /^sub.?total$/i.test(productName)) continue
    lines.push({
      division,
      category: (row[iCat] ?? '').trim() || 'Uncategorised',
      subCategory: (row[iSub] ?? '').trim(),
      productName,
      portion: (row[iPortion] ?? '').trim() || 'Standard',
      quantitySold: num(row[iQty]),
      valueOfSales: num(row[iValue]),
      netValueOfSales: num(row[iNet]),
      grossSales: num(row[iGross]),
      discount: num(row[iDisc]),
      promotion: num(row[iPromo]),
      tax: num(row[iTax]),
    })
  }
  if (!lines.length) throw new Error('No product rows found in this file.')

  const products = aggregate(lines)
  const { categories, divisions, totals } = buildRollups(products)
  const event: EventMeta = {
    title: 'Product Mix',
    area: '',
    manager: '',
    site: '',
    dateSelection: String(year),
    eventId: `year-${year}`,
    eventName: String(year),
    eventDate: `${year}-01-01`,
    sourceFile: fileName,
  }
  return {
    dataset: { event, totals, products, categories, divisions },
    controlNet,
    controlQty,
    lineCount: lines.length,
  }
}
