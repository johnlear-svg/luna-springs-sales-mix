import type { HourlySalesReport, SalesDataset, StoredEvent } from '../types'
import { ensureHourlySales } from './hourly'

export type NewEventInput = {
  name: string
  date: string
  weather: string
  attendees?: number | null
  dataset: SalesDataset
  hourlySales?: HourlySalesReport | null
  sourceFiles?: StoredEvent['sourceFiles']
}

function normalizeAttendees(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n)
}

/** Build a StoredEvent from browser-parsed uploads (no seed data). */
export function createEventFromUploads(input: NewEventInput): StoredEvent {
  const id = `week-${Date.now().toString(36)}`
  const dataset = structuredClone(input.dataset)
  dataset.event = {
    ...dataset.event,
    eventId: id,
    eventName: input.name,
    eventDate: input.date,
    weather: input.weather,
    dateSelection: dataset.event.dateSelection || input.date,
  }
  return {
    id,
    name: input.name,
    date: input.date,
    weather: input.weather,
    attendees: normalizeAttendees(input.attendees),
    savedAt: new Date().toISOString(),
    dataset,
    hourlySales: ensureHourlySales(input.hourlySales),
    exampleCocktails: [],
    brunchRows: [],
    sourceFiles: input.sourceFiles,
  }
}
