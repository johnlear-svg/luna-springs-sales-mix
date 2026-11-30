import type { HourlyAreaBlock, HourlySalesReport, Product, SalesDataset, StoredEvent } from '../types'
import { defaultHourlyTemplate, ensureHourlySales } from './hourly'
import { buildRollups, slugify } from './parseProductSales'

function mergePortions(a: Product['portions'], b: Product['portions']): Product['portions'] {
  const map = new Map<string, { portion: string; quantitySold: number; netValueOfSales: number }>()
  for (const p of [...a, ...b]) {
    const key = p.portion || 'Standard'
    const cur = map.get(key) || { portion: key, quantitySold: 0, netValueOfSales: 0 }
    cur.quantitySold += p.quantitySold
    cur.netValueOfSales += p.netValueOfSales
    map.set(key, cur)
  }
  return [...map.values()].map((p) => ({
    ...p,
    netValueOfSales: Math.round(p.netValueOfSales * 100) / 100,
  }))
}

function mergeProduct(a: Product, b: Product): Product {
  const quantitySold = a.quantitySold + b.quantitySold
  const netValueOfSales = a.netValueOfSales + b.netValueOfSales
  return {
    id: a.id || b.id || slugify(a.productName),
    productName: a.productName || b.productName,
    division: a.division || b.division,
    category: a.category || b.category,
    subCategory: a.subCategory || b.subCategory,
    quantitySold,
    netValueOfSales: Math.round(netValueOfSales * 100) / 100,
    grossSales: Math.round((a.grossSales + b.grossSales) * 100) / 100,
    discount: Math.round((a.discount + b.discount) * 100) / 100,
    valueOfSales: Math.round((a.valueOfSales + b.valueOfSales) * 100) / 100,
    tax: Math.round((a.tax + b.tax) * 100) / 100,
    promotion: Math.round((a.promotion + b.promotion) * 100) / 100,
    portions: mergePortions(a.portions, b.portions),
    avgNetPerUnit: quantitySold ? Math.round((netValueOfSales / quantitySold) * 100) / 100 : 0,
  }
}

export function mergeDatasets(events: StoredEvent[]): SalesDataset {
  if (!events.length) throw new Error('Select at least one event to merge')
  const productMap = new Map<string, Product>()
  for (const ev of events) {
    for (const p of ev.dataset.products) {
      const key = slugify(p.productName)
      const clone = structuredClone(p)
      clone.id = key
      const existing = productMap.get(key)
      productMap.set(key, existing ? mergeProduct(existing, clone) : clone)
    }
  }
  const products = [...productMap.values()]
  const { categories, divisions, totals } = buildRollups(products)
  const names = events.map((e) => e.name).filter(Boolean)
  const dates = events.map((e) => e.date).filter(Boolean).sort()
  const first = events[0].dataset.event
  return {
    event: {
      title: 'Merged product sales',
      area: first.area,
      manager: first.manager,
      site: first.site,
      dateSelection: dates.length ? `${dates[0]} – ${dates[dates.length - 1]}` : '',
      eventId: `merged-${events.map((e) => e.id).join('+').slice(0, 48)}`,
      eventName: names.length <= 3 ? names.join(' + ') : `${names.length} events merged`,
      eventDate: dates[0] || first.eventDate,
      sourceFile: events.map((e) => e.dataset.event.sourceFile).filter(Boolean).join(', '),
      weather: events.map((e) => e.weather).filter(Boolean).join(' / '),
    },
    totals,
    products,
    categories,
    divisions,
  }
}

function unionHours(reports: HourlySalesReport[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of reports) {
    for (const h of r.hours) {
      if (!seen.has(h)) {
        seen.add(h)
        out.push(h)
      }
    }
  }
  return out.length ? out : defaultHourlyTemplate().hours
}

function alignValues(report: HourlySalesReport, hours: string[], areaName: string, divName: string): number[] {
  const area = report.areas.find((a) => a.areaName === areaName)
  const div = area?.divisions.find((d) => d.divisionName === divName)
  if (!div) return hours.map(() => 0)
  return hours.map((h) => {
    const idx = report.hours.indexOf(h)
    return idx >= 0 ? div.values[idx] || 0 : 0
  })
}

export function mergeHourlyReports(events: StoredEvent[]): HourlySalesReport {
  const reports = events.map((e) => ensureHourlySales(e.hourlySales))
  const real = reports.filter((r) => !r.isTemplate)
  const source = real.length ? real : reports
  if (!source.length) return defaultHourlyTemplate()
  const hours = unionHours(source)
  const areaNames = new Set<string>()
  const divKeys = new Map<string, Set<string>>()
  for (const r of source) {
    for (const area of r.areas) {
      areaNames.add(area.areaName)
      if (!divKeys.has(area.areaName)) divKeys.set(area.areaName, new Set())
      for (const d of area.divisions) divKeys.get(area.areaName)!.add(d.divisionName)
    }
  }
  const areas: HourlyAreaBlock[] = [...areaNames].map((areaName) => ({
    areaName,
    divisions: [...(divKeys.get(areaName) || [])].map((divisionName) => {
      const values = hours.map((_, hi) => {
        let sum = 0
        for (const r of source) sum += alignValues(r, hours, areaName, divisionName)[hi] || 0
        return Math.round(sum * 100) / 100
      })
      return { divisionName, values }
    }),
  }))
  const allTemplate = source.every((r) => r.isTemplate)
  return {
    measure: source[0].measure || 'Net Sales Discount Applied',
    isTemplate: allTemplate,
    note: allTemplate
      ? 'Merged sample hourly templates'
      : `Merged hourly nets from ${events.length} events`,
    hours,
    areas,
  }
}

export type MergedReport = {
  dataset: SalesDataset
  hourlySales: HourlySalesReport
  sourceEventIds: string[]
  sourceNames: string[]
  attendees: number | null
}

export function mergeAttendees(events: StoredEvent[]): number | null {
  let sum = 0
  for (const ev of events) {
    const a = ev.attendees
    if (a == null || !Number.isFinite(a) || a <= 0) return null
    sum += a
  }
  return events.length ? sum : null
}

export function mergeEvents(events: StoredEvent[]): MergedReport {
  if (events.length < 1) throw new Error('Select at least one event')
  return {
    dataset: mergeDatasets(events),
    hourlySales: mergeHourlyReports(events),
    sourceEventIds: events.map((e) => e.id),
    sourceNames: events.map((e) => e.name),
    attendees: mergeAttendees(events),
  }
}
