import type { SalesDataset } from '../types'

export const YEARS = [2025, 2026] as const
export type Year = (typeof YEARS)[number]

export type StoredYear = {
  fileName: string
  uploadedAt: string
  controlNet: number | null
  controlQty: number | null
  dataset: SalesDataset
}

export type YearStore = {
  years: Partial<Record<Year, StoredYear>>
  period: string
}

// Parsed figures live only in this browser's localStorage; nothing is sent anywhere.
const KEY = 'year-compare-v1'

export function loadStore(): YearStore {
  const empty: YearStore = { years: {}, period: 'Feb–Nov' }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<YearStore>
    return { years: parsed.years ?? {}, period: parsed.period || empty.period }
  } catch {
    return empty
  }
}

export function saveStore(store: YearStore): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

export function clearStore() {
  localStorage.removeItem(KEY)
}
