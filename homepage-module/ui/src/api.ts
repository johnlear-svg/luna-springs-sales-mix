import type { StoredEvent } from '@weekly/types'
import type { Year, YearStore, StoredYear } from '@year/lib/storage'

export type WeekSummary = {
  id: string
  name: string
  date: string
  savedAt: string
  productCount: number | null
  netValueOfSales: number | null
  sourceFiles?: StoredEvent['sourceFiles'] | null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (res.status === 401) {
    window.location.href = '/login'
    throw new Error('Authentication required')
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export async function fetchWeeks(): Promise<{ weeks: WeekSummary[]; items: StoredEvent[] }> {
  return request('/sales/api/weeks')
}

export async function saveWeek(week: StoredEvent): Promise<void> {
  await request('/sales/api/weeks', { method: 'PUT', body: JSON.stringify(week) })
}

export async function deleteWeek(id: string): Promise<void> {
  await request(`/sales/api/weeks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function fetchYearStore(): Promise<YearStore> {
  const data = await request<{ period: string; years: YearStore['years'] }>('/sales/api/year')
  return { period: data.period || 'Feb–Nov', years: data.years || {} }
}

export async function saveYearStore(store: YearStore): Promise<void> {
  await request('/sales/api/year', { method: 'PUT', body: JSON.stringify(store) })
}

export async function deleteYear(year: Year): Promise<YearStore['years']> {
  const data = await request<{ years: YearStore['years'] }>(`/sales/api/year/${year}`, {
    method: 'DELETE',
  })
  return data.years
}

export async function clearYearStore(): Promise<void> {
  await request('/sales/api/year', { method: 'DELETE' })
}

export type { StoredYear, Year, YearStore }
