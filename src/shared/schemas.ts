import { z } from 'zod'

/**
 * Strip ASCII/Unicode control characters (including CR, LF, TAB, NUL),
 * collapse repeated whitespace, and trim ends.
 */
export function stripControlChars(input: string): string {
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Sanitized short text: hard input cap first, then strip control
 * characters/newlines, then enforce the real length limit. Angle brackets
 * are rejected so a value can never break out of the XML data delimiters
 * used in the prompts.
 */
export function sanitizedText(maxLength: number) {
  return z
    .string()
    .max(maxLength * 2, 'Input too long')
    .transform(stripControlChars)
    .refine((val) => val.length >= 1, 'Value cannot be empty')
    .refine(
      (val) => val.length <= maxLength,
      `Must be ${maxLength} characters or fewer`,
    )
    .refine((val) => !/[<>]/.test(val), 'Angle brackets are not permitted')
}

export const SeasonSchema = z.enum(['spring', 'summer', 'autumn', 'winter'])
export const BestTimeSchema = z.enum(['day', 'night', 'both'])
export const LongevitySchema = z.enum([
  'poor',
  'moderate',
  'long',
  'very_long',
])
export const SillageSchema = z.enum([
  'intimate',
  'moderate',
  'heavy',
  'enormous',
])
export const WeatherConditionSchema = z.enum([
  'clear',
  'cloudy',
  'foggy',
  'rainy',
  'snowy',
  'stormy',
  'unknown',
])

const NotesSchema = z.array(sanitizedText(60)).max(20)

/**
 * One fragrance from the client's collection. Unknown keys are stripped
 * rather than rejected so older stored collections keep working.
 */
export const FragranceInputSchema = z.object({
  id: sanitizedText(120),
  name: sanitizedText(80),
  brand: sanitizedText(80),
  family: sanitizedText(60),
  notes_top: NotesSchema,
  notes_heart: NotesSchema,
  notes_base: NotesSchema,
  best_seasons: z.array(SeasonSchema).min(1).max(4),
  best_time: BestTimeSchema,
  longevity: LongevitySchema,
  sillage: SillageSchema,
  fallback: z.boolean().optional(),
})

export type FragranceInput = z.infer<typeof FragranceInputSchema>

export const WeatherInputSchema = z.object({
  temperature: z.number().finite().min(-60).max(60),
  humidity: z.number().finite().min(0).max(100),
  condition: WeatherConditionSchema,
  forecastTemp: z.number().finite().min(-60).max(60),
})

export type WeatherInput = z.infer<typeof WeatherInputSchema>

export const RecommendRequestSchema = z.object({
  fragrances: z
    .array(FragranceInputSchema)
    .min(1, 'At least one fragrance is required')
    .max(100, 'Collection cannot exceed 100 fragrances'),
  weather: WeatherInputSchema,
})

export type RecommendRequest = z.infer<typeof RecommendRequestSchema>

export const ExtractNotesRequestSchema = z.object({
  name: sanitizedText(100),
})

export type ExtractNotesRequest = z.infer<typeof ExtractNotesRequestSchema>

/**
 * Outgoing Groq JSON for /api/recommend.
 */
export const RecommendationSchema = z.object({
  fragranceId: sanitizedText(120),
  reasoning: sanitizedText(500),
})

export type RecommendationOutput = z.infer<typeof RecommendationSchema>

/**
 * Outgoing Groq JSON for /api/extract-notes.
 */
export const ExtractedFragranceSchema = z.object({
  name: sanitizedText(80),
  brand: sanitizedText(80),
  family: sanitizedText(60),
  notes_top: NotesSchema,
  notes_heart: NotesSchema,
  notes_base: NotesSchema,
  best_seasons: z.array(SeasonSchema).min(1).max(4),
  best_time: BestTimeSchema,
  longevity: LongevitySchema,
  sillage: SillageSchema,
})

export type ExtractedFragrance = z.infer<typeof ExtractedFragranceSchema>
