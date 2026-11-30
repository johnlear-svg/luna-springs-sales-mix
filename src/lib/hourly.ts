import type { HourlyAreaBlock, HourlySalesReport } from '../types'
import template from '../data/hourly-template.json'

export function defaultHourlyTemplate(): HourlySalesReport {
  return structuredClone(template as HourlySalesReport)
}

export function ensureHourlySales(report?: HourlySalesReport | null): HourlySalesReport {
  if (report?.hours?.length && report.areas?.length) return report
  return defaultHourlyTemplate()
}

export function rowTotal(values: number[]): number {
  return values.reduce((s, v) => s + (v || 0), 0)
}

export function areaSubtotal(area: HourlyAreaBlock, hourCount: number): number[] {
  const out = Array.from({ length: hourCount }, () => 0)
  for (const div of area.divisions) {
    div.values.forEach((v, i) => {
      out[i] += v || 0
    })
  }
  return out
}

export function grandTotal(report: HourlySalesReport): number[] {
  const out = Array.from({ length: report.hours.length }, () => 0)
  for (const area of report.areas) {
    const sub = areaSubtotal(area, report.hours.length)
    sub.forEach((v, i) => {
      out[i] += v
    })
  }
  return out
}

export function formatHourlyCell(n: number): string {
  if (!n) return ''
  return new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)
}
