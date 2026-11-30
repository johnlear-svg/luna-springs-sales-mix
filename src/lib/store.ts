import type { HourlySalesReport, SalesDataset, StoredEvent } from '../types'
import seed from '../data/sales.json'
import juneWeeks from '../data/june-week-events.json'
import cocktails from '../data/cocktails.json'
import { defaultHourlyTemplate, ensureHourlySales } from './hourly'
import type { Product } from '../types'

/** Bump when seed shape / week set changes so browsers re-import. */
const STORAGE_KEY = 'nightcap-sales-mix-weeks-v7-sample20'
const ACTIVE_KEY = 'nightcap-sales-mix-active-v7-sample20'

export type NewEventInput = {
  name: string
  date: string
  weather: string
  attendees?: number | null
  dataset: SalesDataset
  hourlySales?: HourlySalesReport | null
  sourceFiles?: StoredEvent['sourceFiles']
}

function cloneSeed(): SalesDataset {
  return structuredClone(seed as SalesDataset)
}

function normalizeAttendees(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n)
}

function exampleCocktails(): Product[] {
  return structuredClone(cocktails as Product[])
}

function normalizeEvent(raw: StoredEvent): StoredEvent {
  return {
    ...raw,
    attendees: normalizeAttendees(raw.attendees),
    hourlySales: ensureHourlySales(raw.hourlySales),
    exampleCocktails: raw.exampleCocktails?.length
      ? raw.exampleCocktails
      : exampleCocktails(),
  }
}

function seedEvent(): StoredEvent {
  const dataset = cloneSeed()
  return {
    id: dataset.event.eventId || 'sample-venue-seed',
    name: dataset.event.eventName || 'Sample Venue · Seed week',
    date: dataset.event.eventDate || '2026-06-01',
    weather: dataset.event.weather || '',
    attendees: null,
    savedAt: new Date().toISOString(),
    dataset: {
      ...dataset,
      event: { ...dataset.event, weather: dataset.event.weather || '' },
    },
    hourlySales: defaultHourlyTemplate(),
    exampleCocktails: exampleCocktails(),
  }
}

function weekSeedEvents(): StoredEvent[] {
  return (juneWeeks as StoredEvent[]).map(normalizeEvent)
}

function readAll(): StoredEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as StoredEvent[]
    return Array.isArray(parsed) ? parsed.map(normalizeEvent) : []
  } catch {
    return []
  }
}

function writeAll(events: StoredEvent[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events.map(normalizeEvent)))
}

export function loadEvents(): StoredEvent[] {
  const existing = readAll()
  if (existing.length > 0) return existing
  const weeks = weekSeedEvents()
  const seeded = weeks.length ? weeks : [seedEvent()]
  writeAll(seeded)
  // Prefer the latest week so 10-week trackers are fully populated.
  localStorage.setItem(ACTIVE_KEY, seeded[seeded.length - 1].id)
  return seeded
}

/** Reset library to the sample week seed (dev / redesign helper). */
export function resetToJuneWeeks(): StoredEvent[] {
  const seeded = weekSeedEvents()
  writeAll(seeded)
  localStorage.setItem(ACTIVE_KEY, seeded[seeded.length - 1]?.id ?? '')
  return seeded
}

export function getActiveEventId(events: StoredEvent[]): string {
  const saved = localStorage.getItem(ACTIVE_KEY)
  if (saved && events.some((e) => e.id === saved)) return saved
  return events[0]?.id ?? ''
}

export function setActiveEventId(id: string) {
  localStorage.setItem(ACTIVE_KEY, id)
}

export function upsertEvent(event: StoredEvent): StoredEvent[] {
  const normalized = normalizeEvent(event)
  const all = readAll()
  const idx = all.findIndex((e) => e.id === normalized.id)
  const next = [...all]
  if (idx >= 0) next[idx] = normalized
  else next.unshift(normalized)
  writeAll(next)
  setActiveEventId(normalized.id)
  return loadEvents()
}

export function applyMetaToEvent(
  event: StoredEvent,
  meta: { name: string; date: string; weather: string; attendees?: number | null },
): StoredEvent {
  const dataset = structuredClone(event.dataset)
  dataset.event = {
    ...dataset.event,
    eventName: meta.name,
    eventDate: meta.date,
    weather: meta.weather,
    dateSelection: meta.date,
  }
  return {
    ...event,
    name: meta.name,
    date: meta.date,
    weather: meta.weather,
    attendees: normalizeAttendees(meta.attendees),
    savedAt: new Date().toISOString(),
    dataset,
    hourlySales: ensureHourlySales(event.hourlySales),
    exampleCocktails: event.exampleCocktails?.length
      ? event.exampleCocktails
      : exampleCocktails(),
  }
}

export function deleteEvent(id: string): StoredEvent[] {
  let all = readAll().filter((e) => e.id !== id)
  if (all.length === 0) {
    const weeks = weekSeedEvents()
    all = weeks.length ? weeks : [seedEvent()]
  }
  writeAll(all)
  const active = localStorage.getItem(ACTIVE_KEY)
  if (!active || active === id) setActiveEventId(all[0].id)
  return all
}

/**
 * STUB — future auto-ingest:
 * When weekly POS exports land (date-stamped product + hourly), pull by date range,
 * create/update the matching week report once validated, and skip the manual upload UI.
 * Do not build full auto-ingest yet.
 */
export function stubAutoIngestWeekFromDate(_isoDate: string): never {
  throw new Error('Auto-ingest not implemented yet — stub only')
}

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
    exampleCocktails: exampleCocktails(),
    sourceFiles: input.sourceFiles,
  }
}
