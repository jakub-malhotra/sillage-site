import type { WeatherData } from '~/types'

export const FALLBACK_LAT = 40.7128
export const FALLBACK_LON = -74.006

interface GeolocationLike {
  getCurrentPosition: (
    success: (position: {
      coords: { latitude: number; longitude: number }
    }) => void,
    error: (error: { message: string }) => void,
    options?: PositionOptions,
  ) => void
}

export async function getCurrentWeather(
  geolocation?: GeolocationLike | null,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherData> {
  const geo =
    geolocation !== undefined
      ? geolocation
      : typeof navigator !== 'undefined'
        ? navigator.geolocation
        : null

  return new Promise((resolve, reject) => {
    if (!geo) {
      console.warn('Geolocation not supported, using fallback location (New York)')
      fetchWeatherData(FALLBACK_LAT, FALLBACK_LON, fetchImpl)
        .then(resolve)
        .catch(reject)
      return
    }

    geo.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords
          const weather = await fetchWeatherData(latitude, longitude, fetchImpl)
          resolve(weather)
        } catch {
          console.warn('Failed to fetch weather for current position, using fallback')
          fetchWeatherData(FALLBACK_LAT, FALLBACK_LON, fetchImpl)
            .then(resolve)
            .catch(reject)
        }
      },
      async (error) => {
        console.warn(
          `Location access denied (${error.message}), using fallback location (New York)`,
        )
        try {
          const weather = await fetchWeatherData(
            FALLBACK_LAT,
            FALLBACK_LON,
            fetchImpl,
          )
          resolve(weather)
        } catch (err) {
          reject(new Error(`Location access denied and fallback failed: ${err}`))
        }
      },
      { timeout: 5000, enableHighAccuracy: false },
    )
  })
}

export async function fetchWeatherData(
  lat: number,
  lon: number,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherData> {
  const currentUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code&hourly=temperature_2m&forecast_days=1`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)
  let response: Response
  try {
    response = await fetchImpl(currentUrl, { signal: controller.signal })
  } finally {
    clearTimeout(timeout)
  }
  if (!response.ok) {
    throw new Error('Weather fetch failed')
  }

  let data: {
    current: { temperature_2m: number; relative_humidity_2m: number; weather_code: number }
    hourly: { temperature_2m: Array<number> }
  }
  try {
    data = await response.json()
  } catch {
    throw new Error('Weather data was unreadable. Please try again.')
  }

  // Get 6-hour forecast (6 hours from now)
  const currentHour = new Date().getHours()
  const forecastIndex = currentHour + 6
  const forecastTemp =
    data.hourly.temperature_2m[Math.min(forecastIndex, 23)] ??
    data.current.temperature_2m

  return {
    temperature: data.current.temperature_2m,
    humidity: data.current.relative_humidity_2m,
    condition: getWeatherCondition(data.current.weather_code),
    forecastTemp,
  }
}

export function getWeatherCondition(code: number): string {
  // WMO Weather interpretation codes
  if (code === 0) return 'clear'
  if (code >= 1 && code <= 3) return 'cloudy'
  if (code >= 45 && code <= 48) return 'foggy'
  if (code >= 51 && code <= 67) return 'rainy'
  if (code >= 71 && code <= 77) return 'snowy'
  if (code >= 80 && code <= 82) return 'rainy'
  if (code >= 85 && code <= 86) return 'snowy'
  if (code >= 95) return 'stormy'
  return 'unknown'
}

export function getSeasonFromMonth(
  date: Date = new Date(),
): 'spring' | 'summer' | 'autumn' | 'winter' {
  const month = date.getMonth()
  if (month >= 2 && month <= 4) return 'spring'
  if (month >= 5 && month <= 7) return 'summer'
  if (month >= 8 && month <= 10) return 'autumn'
  return 'winter'
}

export function getTimeOfDay(date: Date = new Date()): 'day' | 'night' {
  const hour = date.getHours()
  return hour >= 6 && hour < 18 ? 'day' : 'night'
}
