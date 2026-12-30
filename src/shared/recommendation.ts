import {
  ExtractedFragranceSchema,
  RecommendationSchema,
} from './schemas.js'
import type { ExtractedFragrance, FragranceInput } from './schemas.js'

export interface RecommendationResult {
  fragrance: FragranceInput
  reasoning: string
  fallback: boolean
  fallbackReason?: string
}

/**
 * Parse the raw Groq content for /api/recommend. Any malformed JSON,
 * unexpected shape, or unknown fragrance id falls back to the first
 * fragrance in the collection instead of erroring, and the fallback is
 * always flagged so the client can tell it apart from a real pick.
 */
export function stripJsonFences(content: unknown): string {
  if (typeof content !== 'string') return ''
  return content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

export function parseRecommendationContent(
  content: unknown,
  fragrances: Array<FragranceInput>,
): RecommendationResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripJsonFences(content))
  } catch {
    return {
      fragrance: fragrances[0],
      reasoning:
        'The recommendation model returned invalid JSON, so the first fragrance in your collection was selected as a fallback.',
      fallback: true,
      fallbackReason: 'invalid_llm_json',
    }
  }

  const validation = RecommendationSchema.safeParse(parsed)
  if (!validation.success) {
    return {
      fragrance: fragrances[0],
      reasoning:
        'The recommendation model returned an unexpected response shape, so the first fragrance in your collection was selected as a fallback.',
      fallback: true,
      fallbackReason: 'invalid_llm_response',
    }
  }

  const result = validation.data
  const selectedFragrance = fragrances.find((f) => f.id === result.fragranceId)
  if (!selectedFragrance) {
    return {
      fragrance: fragrances[0],
      reasoning: result.reasoning,
      fallback: true,
      fallbackReason: 'unknown_fragrance_id',
    }
  }

  return {
    fragrance: selectedFragrance,
    reasoning: result.reasoning,
    fallback: false,
  }
}

export type ExtractResult =
  | { success: true; fragrance: ExtractedFragrance }
  | {
      success: false
      error: string
      issues?: Array<{ path: string; message: string }>
    }

/**
 * Parse the raw Groq content for /api/extract-notes. Unlike recommend,
 * there is no safe fallback fragrance to invent, so malformed output is
 * reported as an error for the client to retry.
 */
export function parseExtractedContent(content: unknown): ExtractResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripJsonFences(content))
  } catch {
    return {
      success: false,
      error: 'The fragrance model returned invalid JSON. Please try again.',
    }
  }

  const validation = ExtractedFragranceSchema.safeParse(parsed)
  if (!validation.success) {
    return {
      success: false,
      error:
        'The fragrance model returned data that did not match the expected schema. Please try again.',
      issues: validation.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    }
  }

  return { success: true, fragrance: validation.data }
}
