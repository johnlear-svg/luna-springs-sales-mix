import * as XLSX from 'xlsx'
import type { HourlyAreaBlock, HourlySalesReport } from '../types'
import { defaultHourlyTemplate, ensureHourlySales } from './hourly'

function str(v: unknown): string {
  if (v == null) return ''
  return String(v).trim()
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v.replace(/,/g, '').replace(/£/g, '').trim())
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

function isHourlyShape(value: unknown): value is HourlySalesReport {
  if (!value || typeof value !== 'object') return false
  const v = value as HourlySalesReport
  return Array.isArray(v.hours) && Array.isArray(v.areas) && v.hours.length > 0
}

export function parseHourlyJson(text: string): HourlySalesReport {
  const parsed = JSON.parse(text) as unknown
  if (!isHourlyShape(parsed)) {
    throw new Error('Hourly JSON must include hours[] and areas[]')
  }
  return {
    measure: parsed.measure || 'Net Sales Discount Applied',
    isTemplate: Boolean(parsed.isTemplate),
    note: parsed.note,
    hours: parsed.hours.map(str),
    areas: parsed.areas.map((area) => ({
      areaName: str(area.areaName) || 'Area',
      divisions: (area.divisions || []).map((d) => ({
        divisionName: str(d.divisionName) || 'Division',
        values: parsed.hours.map((_, i) => num(d.values?.[i])),
      })),
    })),
  }
}

function rowsFromCsvOrBook(data: ArrayBuffer | string): unknown[][] {
  const workbook =
    typeof data === 'string'
      ? XLSX.read(data, { type: 'string', FS: ',', raw: false })
      : XLSX.read(data, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('Hourly file has no sheets')
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    defval: null,
    raw: false,
  }) as unknown[][]
}

export function parseHourlyRows(rows: unknown[][]): HourlySalesReport {
  let headerIdx = -1
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const joined = (rows[i] || []).map(str).join('|').toLowerCase()
    if (joined.includes('division') && (joined.includes(':') || joined.includes('area'))) {
      headerIdx = i
      break
    }
  }
  if (headerIdx < 0) throw new Error('Could not find hourly header row')

  const header = (rows[headerIdx] || []).map(str)
  const hourCols: { idx: number; label: string }[] = []
  for (let i = 0; i < header.length; i++) {
    const h = header[i]
    if (/^\d{1,2}:\d{2}$/.test(h)) hourCols.push({ idx: i, label: h })
  }
  if (!hourCols.length) throw new Error('No hour columns found')

  const iArea = header.findIndex((h) => /area/i.test(h))
  const iDiv = header.findIndex((h) => /division/i.test(h))
  if (iDiv < 0) throw new Error('Missing Division Name column')

  const areas: HourlyAreaBlock[] = []
  let currentArea = 'Main Bar'

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || []
    const divName = str(row[iDiv])
    const areaCell = iArea >= 0 ? str(row[iArea]) : ''
    if (/^total$/i.test(divName) || /^sub.?total$/i.test(divName)) continue
    if (/^total$/i.test(areaCell) || /^sub.?total$/i.test(areaCell)) continue
    // Some exports put Total in the area column with empty division
    if (!divName && /^total$/i.test(areaCell)) continue
    if (!divName) continue

    if (areaCell && !/^sub.?total$/i.test(areaCell) && !/^total$/i.test(areaCell)) {
      currentArea = areaCell
    }

    const values = hourCols.map(({ idx }) => num(row[idx]))
    let area = areas.find((a) => a.areaName === currentArea)
    if (!area) {
      area = { areaName: currentArea, divisions: [] }
      areas.push(area)
    }
    area.divisions.push({ divisionName: divName, values })
  }

  if (!areas.length) throw new Error('No hourly division rows found')

  return {
    measure: 'Net Sales Discount Applied',
    isTemplate: false,
    note: 'Imported hourly report',
    hours: hourCols.map((h) => h.label),
    areas,
  }
}

export function parseHourlyWorkbook(data: ArrayBuffer): HourlySalesReport {
  return parseHourlyRows(rowsFromCsvOrBook(data))
}

export function parseHourlyCsv(text: string): HourlySalesReport {
  return parseHourlyRows(rowsFromCsvOrBook(text))
}

export async function parseHourlyFile(file: File): Promise<HourlySalesReport> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.json')) {
    return ensureHourlySales(parseHourlyJson(await file.text()))
  }
  if (name.endsWith('.csv') || file.type.includes('csv')) {
    return ensureHourlySales(parseHourlyCsv(await file.text()))
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    return ensureHourlySales(parseHourlyWorkbook(await file.arrayBuffer()))
  }
  try {
    return ensureHourlySales(parseHourlyJson(await file.text()))
  } catch {
    return ensureHourlySales(parseHourlyWorkbook(await file.arrayBuffer()))
  }
}

export function hourlyOrTemplate(report?: HourlySalesReport | null): HourlySalesReport {
  return report ? ensureHourlySales(report) : defaultHourlyTemplate()
}
