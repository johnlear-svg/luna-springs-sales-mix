import * as XLSX from 'xlsx'
import type { BrunchRow } from './brunch'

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

function findHeader(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const joined = (rows[i] || []).map(str).join('|').toLowerCase()
    if (joined.includes('product') && (joined.includes('quantity') || joined.includes('qty'))) {
      return i
    }
  }
  // Some brunch exports are headerless; treat first non-empty as data with positional cols.
  return -1
}

function colIndex(headers: string[], ...candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase())
  for (const c of candidates) {
    const i = lower.findIndex((h) => h === c.toLowerCase() || h.includes(c.toLowerCase()))
    if (i >= 0) return i
  }
  return -1
}

export function parseBrunchRows(rows: unknown[][]): BrunchRow[] {
  if (!rows.length) return []
  const headerIdx = findHeader(rows)
  const out: BrunchRow[] = []

  if (headerIdx < 0) {
    for (const row of rows) {
      const productName = str(row?.[3] || row?.[0])
      if (!productName || /^total$/i.test(productName)) continue
      out.push({
        division: str(row?.[0]) || 'Wet',
        category: str(row?.[1]) || '',
        subCategory: str(row?.[2]) || '',
        productName,
        portion: str(row?.[4]) || 'Standard',
        quantitySold: num(row?.[5] ?? row?.[4]),
      })
    }
    return out.filter((r) => r.quantitySold > 0 || r.productName)
  }

  const headers = (rows[headerIdx] || []).map(str)
  const iDiv = colIndex(headers, 'division')
  const iCat = colIndex(headers, 'category')
  const iSub = colIndex(headers, 'sub category', 'subcategory', 'sub-category')
  const iName = colIndex(headers, 'product name', 'product', 'item')
  const iPortion = colIndex(headers, 'portion', 'size')
  const iQty = colIndex(headers, 'quantity sold', 'quantity', 'qty')

  if (iName < 0 || iQty < 0) throw new Error('Brunch file needs Product Name and Quantity columns')

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || []
    const productName = str(row[iName])
    if (!productName || /^total$/i.test(productName)) continue
    const quantitySold = num(row[iQty])
    if (!quantitySold) continue
    out.push({
      division: iDiv >= 0 ? str(row[iDiv]) : '',
      category: iCat >= 0 ? str(row[iCat]) : '',
      subCategory: iSub >= 0 ? str(row[iSub]) : '',
      productName,
      portion: iPortion >= 0 ? str(row[iPortion]) : 'Standard',
      quantitySold,
    })
  }
  return out
}

export async function parseBrunchFile(file: File): Promise<BrunchRow[]> {
  const name = file.name.toLowerCase()
  let rows: unknown[][]
  if (name.endsWith('.csv') || file.type.includes('csv') || file.type === 'text/plain') {
    const text = await file.text()
    const wb = XLSX.read(text, { type: 'string', FS: ',', raw: false })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    if (!sheet) throw new Error('Brunch CSV has no sheets')
    rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: false }) as unknown[][]
  } else if (name.endsWith('.json') || file.type.includes('json')) {
    const parsed = JSON.parse(await file.text()) as BrunchRow[]
    if (!Array.isArray(parsed)) throw new Error('Brunch JSON must be an array of rows')
    return parsed
  } else {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    if (!sheet) throw new Error('Brunch workbook has no sheets')
    rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: false }) as unknown[][]
  }
  const parsed = parseBrunchRows(rows)
  if (!parsed.length) throw new Error('No brunch rows found in this file')
  return parsed
}
