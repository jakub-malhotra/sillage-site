import { z } from 'zod'
import { MY_FRAGRANCES } from './fragrances'
import type { FragranceInput } from '~/shared/schemas'
import {
  FragranceInputSchema,
  WeatherInputSchema,
  sanitizedText,
} from '~/shared/schemas'

export const MAX_COLLECTION_SIZE = 100
export const MAX_HISTORY_SIZE = 50
export const COLLECTION_STORAGE_KEY = 'myCollection'
export const HISTORY_STORAGE_KEY = 'history'

/**
 * Validate a stored collection. Legacy string IDs are resolved against the
 * built-in catalogue, malformed entries are dropped, angle brackets are
 * rejected by FragranceInputSchema, entries are deduplicated by ID, and the
 * result is capped. Anything that is not an array becomes an empty list.
 */
export function parseCollection(raw: unknown): Array<FragranceInput> {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: Array<FragranceInput> = []
  for (const item of raw) {
    if (result.length >= MAX_COLLECTION_SIZE) break
    const candidate =
      typeof item === 'string'
        ? MY_FRAGRANCES.find((f) => f.id === item)
        : item
    if (!candidate) continue
    const parsed = FragranceInputSchema.safeParse(candidate)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    result.push(parsed.data)
  }
  return result
}

export function loadCollection(): Array<FragranceInput> {
  if (typeof window === 'undefined') return []
  try {
    const item = window.localStorage.getItem(COLLECTION_STORAGE_KEY)
    return item ? parseCollection(JSON.parse(item)) : []
  } catch {
    return []
  }
}

const HistoryEntrySchema = z.object({
  fragrance: FragranceInputSchema,
  reasoning: sanitizedText(500),
  timestamp: z.number().finite().nonnegative(),
  weather: WeatherInputSchema,
  fallback: z.boolean().optional(),
  fallbackReason: sanitizedText(80).optional(),
})

export type HistoryEntry = z.infer<typeof HistoryEntrySchema>

export function parseHistory(raw: unknown): Array<HistoryEntry> {
  if (!Array.isArray(raw)) return []
  const result: Array<HistoryEntry> = []
  for (const item of raw) {
    if (result.length >= MAX_HISTORY_SIZE) break
    const parsed = HistoryEntrySchema.safeParse(item)
    if (parsed.success) result.push(parsed.data)
  }
  return result
}

export function loadHistory(): Array<HistoryEntry> {
  if (typeof window === 'undefined') return []
  try {
    const item = window.localStorage.getItem(HISTORY_STORAGE_KEY)
    return item ? parseHistory(JSON.parse(item)) : []
  } catch {
    return []
  }
}
