import { describe, expect, it } from 'vitest'
import {
  EXTRACT_SYSTEM_PROMPT,
  RECOMMEND_SYSTEM_PROMPT,
  buildExtractUserPrompt,
  buildRecommendUserPrompt,
} from '../src/shared/prompt.ts'
import {
  parseExtractedContent,
  parseRecommendationContent,
} from '../src/shared/recommendation.ts'
import type { FragranceInput } from '../src/shared/schemas.ts'

const fragrances: Array<FragranceInput> = [
  {
    id: 'bleu-chanel',
    name: 'Bleu de Chanel',
    brand: 'Chanel',
    family: 'Woody Aromatic',
    notes_top: ['Grapefruit'],
    notes_heart: ['Ginger'],
    notes_base: ['Cedar'],
    best_seasons: ['spring', 'summer', 'autumn'],
    best_time: 'both',
    longevity: 'long',
    sillage: 'moderate',
  },
  {
    id: 'aventus',
    name: 'Aventus',
    brand: 'Creed',
    family: 'Chypre Fruity',
    notes_top: ['Pineapple'],
    notes_heart: ['Birch'],
    notes_base: ['Musk'],
    best_seasons: ['spring', 'summer'],
    best_time: 'day',
    longevity: 'long',
    sillage: 'heavy',
  },
]

describe('parseRecommendationContent & fallback logic', () => {
  it('parses valid JSON without triggering fallback', () => {
    const result = parseRecommendationContent(
      JSON.stringify({
        fragranceId: 'aventus',
        reasoning: 'Bright pineapple suits a mild spring day.',
      }),
      fragrances,
    )
    expect(result.fallback).toBe(false)
    expect(result.fragrance.id).toBe('aventus')
    expect(result.reasoning).toContain('pineapple')
  })

  it('falls back to the first fragrance on malformed JSON', () => {
    const result = parseRecommendationContent('{ not valid json', fragrances)
    expect(result.fallback).toBe(true)
    expect(result.fallbackReason).toBe('invalid_llm_json')
    expect(result.fragrance.id).toBe('bleu-chanel')
  })

  it('falls back on unexpected response shape', () => {
    const result = parseRecommendationContent(
      JSON.stringify({ fragranceId: 42 }),
      fragrances,
    )
    expect(result.fallback).toBe(true)
    expect(result.fallbackReason).toBe('invalid_llm_response')
    expect(result.fragrance.id).toBe('bleu-chanel')
  })

  it('falls back on unknown fragrance id but keeps reasoning', () => {
    const result = parseRecommendationContent(
      JSON.stringify({
        fragranceId: 'imaginary-scent',
        reasoning: 'A great fit today.',
      }),
      fragrances,
    )
    expect(result.fallback).toBe(true)
    expect(result.fallbackReason).toBe('unknown_fragrance_id')
    expect(result.fragrance.id).toBe('bleu-chanel')
    expect(result.reasoning).toBe('A great fit today.')
  })

  it('falls back on empty content', () => {
    const result = parseRecommendationContent(undefined, fragrances)
    expect(result.fallback).toBe(true)
    expect(result.fallbackReason).toBe('invalid_llm_json')
  })
})

describe('parseExtractedContent', () => {
  const valid = {
    name: 'Aventus',
    brand: 'Creed',
    family: 'Chypre Fruity',
    notes_top: ['Pineapple', 'Bergamot'],
    notes_heart: ['Birch'],
    notes_base: ['Musk', 'Oak Moss'],
    best_seasons: ['spring', 'summer'],
    best_time: 'day',
    longevity: 'long',
    sillage: 'heavy',
  }

  it('parses valid extracted fragrance JSON', () => {
    const result = parseExtractedContent(JSON.stringify(valid))
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.fragrance.name).toBe('Aventus')
      expect(result.fragrance.best_seasons).toEqual(['spring', 'summer'])
    }
  })

  it('reports an error on malformed JSON', () => {
    const result = parseExtractedContent('not json at all')
    expect(result.success).toBe(false)
  })

  it('reports schema issues on invalid enums', () => {
    const result = parseExtractedContent(
      JSON.stringify({ ...valid, longevity: 'eternal' }),
    )
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.issues?.some((i) => i.path === 'longevity')).toBe(true)
    }
  })
})

describe('prompt-injection defense', () => {
  it('keeps user data out of the system prompts and inside delimiters', () => {
    const recommendPrompt = buildRecommendUserPrompt({
      fragrances,
      weather: {
        temperature: 11,
        humidity: 55,
        condition: 'cloudy',
        forecastTemp: 9,
      },
    })
    expect(recommendPrompt).toContain('<user_input_json>')
    expect(recommendPrompt).toContain('</user_input_json>')
    expect(recommendPrompt).toContain('Bleu de Chanel')
    expect(RECOMMEND_SYSTEM_PROMPT).not.toContain('Bleu de Chanel')
    expect(RECOMMEND_SYSTEM_PROMPT).toContain('untrusted data')

    const extractPrompt = buildExtractUserPrompt({ name: 'Aventus by Creed' })
    expect(extractPrompt).toContain('<user_input_json>')
    expect(extractPrompt).toContain('Aventus by Creed')
    expect(EXTRACT_SYSTEM_PROMPT).not.toContain('Aventus by Creed')
    expect(EXTRACT_SYSTEM_PROMPT).toContain('untrusted data')
  })
})
