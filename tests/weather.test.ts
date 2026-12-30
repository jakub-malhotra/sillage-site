import { describe, expect, it, vi } from 'vitest'
import {
  FALLBACK_LAT,
  FALLBACK_LON,
  getCurrentWeather,
  getSeasonFromMonth,
  getTimeOfDay,
  getWeatherCondition,
} from '../src/lib/weather.ts'

function mockFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({
      current: {
        temperature_2m: 18.5,
        relative_humidity_2m: 60,
        weather_code: 0,
      },
      hourly: {
        temperature_2m: Array.from({ length: 24 }, () => 20),
      },
    }),
  })
}

describe('getWeatherCondition', () => {
  it('maps WMO codes to conditions', () => {
    expect(getWeatherCondition(0)).toBe('clear')
    expect(getWeatherCondition(2)).toBe('cloudy')
    expect(getWeatherCondition(48)).toBe('foggy')
    expect(getWeatherCondition(63)).toBe('rainy')
    expect(getWeatherCondition(73)).toBe('snowy')
    expect(getWeatherCondition(86)).toBe('snowy')
    expect(getWeatherCondition(95)).toBe('stormy')
    expect(getWeatherCondition(4)).toBe('unknown')
  })
})

describe('getSeasonFromMonth / getTimeOfDay', () => {
  it('maps months to seasons', () => {
    expect(getSeasonFromMonth(new Date(2026, 3, 15))).toBe('spring')
    expect(getSeasonFromMonth(new Date(2026, 6, 15))).toBe('summer')
    expect(getSeasonFromMonth(new Date(2026, 9, 15))).toBe('autumn')
    expect(getSeasonFromMonth(new Date(2026, 11, 15))).toBe('winter')
  })

  it('maps hours to day/night', () => {
    expect(getTimeOfDay(new Date(2026, 6, 15, 12))).toBe('day')
    expect(getTimeOfDay(new Date(2026, 6, 15, 23))).toBe('night')
  })
})

describe('getCurrentWeather fallback', () => {
  it('falls back to New York when geolocation is unavailable', async () => {
    const fetchImpl = mockFetch()
    const weather = await getCurrentWeather(
      null,
      fetchImpl as unknown as typeof fetch,
    )
    expect(weather.temperature).toBe(18.5)
    expect(weather.condition).toBe('clear')
    expect(fetchImpl).toHaveBeenCalledOnce()
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain(
      `latitude=${FALLBACK_LAT}&longitude=${FALLBACK_LON}`,
    )
  })

  it('falls back to New York when permission is denied', async () => {
    const fetchImpl = mockFetch()
    const deniedGeo = {
      getCurrentPosition: (
        _success: (pos: {
          coords: { latitude: number; longitude: number }
        }) => void,
        error: (err: { message: string }) => void,
      ) => {
        error({ message: 'Permission denied' })
      },
    }
    const weather = await getCurrentWeather(
      deniedGeo,
      fetchImpl as unknown as typeof fetch,
    )
    expect(weather.humidity).toBe(60)
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain(
      `latitude=${FALLBACK_LAT}`,
    )
  })

  it('uses detected coordinates when geolocation succeeds', async () => {
    const fetchImpl = mockFetch()
    const okGeo = {
      getCurrentPosition: (
        success: (pos: {
          coords: { latitude: number; longitude: number }
        }) => void,
      ) => {
        success({ coords: { latitude: 45.4215, longitude: -75.6972 } })
      },
    }
    const weather = await getCurrentWeather(
      okGeo,
      fetchImpl as unknown as typeof fetch,
    )
    expect(weather.forecastTemp).toBe(20)
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('latitude=45.4215')
  })
})
