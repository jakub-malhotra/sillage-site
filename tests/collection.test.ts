import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  COLLECTION_STORAGE_KEY,
  MAX_COLLECTION_SIZE,
  loadCollection,
  parseCollection,
  parseHistory,
} from '../src/lib/collection.ts'

const valid = {
  id: 'bleu-chanel',
  name: 'Bleu de Chanel',
  brand: 'Chanel',
  family: 'Woody Aromatic',
  notes_top: ['Grapefruit'],
  notes_heart: ['Ginger'],
  notes_base: ['Cedar'],
  best_seasons: ['spring'],
  best_time: 'both',
  longevity: 'long',
  sillage: 'moderate',
}

function mockBrowserStorage(rawValue: string | null) {
  const storage = {
    getItem: vi.fn((key: string) =>
      key === COLLECTION_STORAGE_KEY ? rawValue : null,
    ),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  }
  vi.stubGlobal('window', { localStorage: storage })
  return storage
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('collection localStorage validation', () => {
  it('filters malformed entries, sanitizes control chars, rejects angle brackets, deduplicates', () => {
    const payload = [
      { ...valid, name: '  Bleu\nde Chanel  ' },
      { ...valid, name: 'Duplicate id' },
      { ...valid, id: 'xss', name: '<script>alert(1)</script>' },
      { ...valid, id: 'empty', name: '   \t  ' },
      { ...valid, id: 'bad-enum', longevity: 'forever' },
      { ...valid, id: '' },
      null,
      42,
      { name: 'No id' },
    ]
    const collection = parseCollection(payload)
    expect(collection).toHaveLength(1)
    expect(collection[0]).toMatchObject({
      id: 'bleu-chanel',
      name: 'Bleu de Chanel',
    })
  })

  it('resolves legacy string IDs against the catalogue and drops unknown ones', () => {
    const collection = parseCollection(['bleu-chanel', 'not-a-real-id'])
    expect(collection).toHaveLength(1)
    expect(collection[0].name).toBe('Bleu de Chanel')
  })

  it('caps collection at MAX_COLLECTION_SIZE', () => {
    const entries = Array.from(
      { length: MAX_COLLECTION_SIZE + 12 },
      (_, i) => ({ ...valid, id: `frag-${i}`, name: `Fragrance ${i}` }),
    )
    expect(parseCollection(entries)).toHaveLength(MAX_COLLECTION_SIZE)
  })

  it('returns empty array on corrupted JSON or non-array payloads', () => {
    mockBrowserStorage('{not valid json')
    expect(loadCollection()).toEqual([])
    expect(parseCollection('nope')).toEqual([])
    expect(parseCollection(null)).toEqual([])
  })

  it('loads a valid stored collection from localStorage', () => {
    mockBrowserStorage(JSON.stringify([valid]))
    expect(loadCollection()).toHaveLength(1)
  })
})

describe('history localStorage validation', () => {
  it('keeps valid entries and drops malformed ones', () => {
    const entry = {
      fragrance: valid,
      reasoning: 'Fits a clear spring day.',
      timestamp: 1767225600000,
      weather: {
        temperature: 18,
        humidity: 40,
        condition: 'clear',
        forecastTemp: 20,
      },
    }
    const history = parseHistory([
      entry,
      { ...entry, timestamp: 'yesterday' },
      { ...entry, reasoning: '<b>bad</b>' },
      null,
    ])
    expect(history).toHaveLength(1)
    expect(history[0].fragrance.id).toBe('bleu-chanel')
  })
})
