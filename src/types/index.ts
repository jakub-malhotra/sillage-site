export interface Fragrance {
  id: string
  name: string
  brand: string
  family: string
  notes_top: Array<string>
  notes_heart: Array<string>
  notes_base: Array<string>
  best_seasons: Array<'spring' | 'summer' | 'autumn' | 'winter'>
  best_time: 'day' | 'night' | 'both'
  longevity: 'poor' | 'moderate' | 'long' | 'very_long'
  sillage: 'intimate' | 'moderate' | 'heavy' | 'enormous'
}

export interface WeatherData {
  temperature: number
  humidity: number
  condition: string
  forecastTemp: number
}

export interface Recommendation {
  fragrance: Fragrance
  reasoning: string
  fallback?: boolean
  fallbackReason?: string
  timestamp: number
  weather: WeatherData
}
