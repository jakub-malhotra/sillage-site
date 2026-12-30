import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { Fragrance, WeatherData } from '~/types'
import { useLocalStorage } from '~/hooks/useLocalStorage'
import { getCurrentWeather } from '~/lib/weather'
import { MY_FRAGRANCES } from '~/lib/fragrances'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Sillage - Daily Fragrance Recommendations' },
      {
        name: 'description',
        content: 'Discover your scent for today based on real-time weather, temperature, and personal fragrance collection with Sillage.',
      },
      { property: 'og:title', content: 'Sillage - Daily Fragrance Recommendations' },
      {
        property: 'og:description',
        content: 'Discover your scent for today based on real-time weather, temperature, and personal fragrance collection with Sillage.',
      },
      { property: 'og:image', content: '/og-image.png' },
    ],
  }),
  component: Dashboard,
})

function Dashboard() {
  const [myCollection, setMyCollection] = useLocalStorage<Array<any>>('myCollection', [])
  const [, setHistory] = useLocalStorage<Array<{ fragrance: Fragrance; reasoning: string; timestamp: number; weather: WeatherData }>>('history', [])

  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recommendation, setRecommendation] = useState<{ fragrance: Fragrance; reasoning: string; fallback?: boolean; fallbackReason?: string } | null>(null)

  // Resolve full fragrance objects from collection
  const ownedFragrances: Array<Fragrance> = useMemo(() => {
    return myCollection
      .map(item => {
        if (typeof item === 'string') {
          return MY_FRAGRANCES.find(f => f.id === item) || null
        }
        return item
      })
      .filter((f): f is Fragrance => f !== null)
  }, [myCollection])

  // Automatically migrate legacy string IDs to full objects if detected
  useEffect(() => {
    const hasStringIds = myCollection.some(item => typeof item === 'string')
    if (hasStringIds && ownedFragrances.length > 0) {
      setMyCollection(ownedFragrances)
    }
  }, [myCollection, ownedFragrances, setMyCollection])

  // Load weather on mount with unmount cleanup safety
  useEffect(() => {
    let isMounted = true

    const load = async () => {
      try {
        const data = await getCurrentWeather()
        if (isMounted) {
          setWeather(data)
          setError(null)
        }
      } catch {
        if (isMounted) {
          setError('Could not get location/weather. Please enable location access.')
        }
      }
    }

    load()

    return () => {
      isMounted = false
    }
  }, [])

  const handleRetryWeather = async () => {
    setError(null)
    setWeather(null)
    try {
      const data = await getCurrentWeather()
      setWeather(data)
    } catch {
      setError('Could not get location/weather. Please enable location access.')
    }
  }

  const handleRecommend = async () => {
    if (ownedFragrances.length === 0) {
      setError('Add fragrances to your wardrobe first')
      return
    }
    if (!weather) {
      setError('Weather data not available')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fragrances: ownedFragrances, weather }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
      }

      const rec = await response.json()
      setRecommendation(rec)

      // Save to history
      setHistory(prev => [{ ...rec, timestamp: Date.now(), weather }, ...prev].slice(0, 50))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (
        message.includes('rate_limit') ||
        message.includes('Rate limit') ||
        message.includes('rate_limit_exceeded')
      ) {
        setError('Failed to get recommendation. Rate Limit Exceeded')
      } else {
        setError(`Failed to get recommendation. ${message}`)
      }
    } finally {
      setLoading(false)
    }
  }

  const getBgGradientClass = (family?: string) => {
    if (!family) return 'bg-amber-50'

    const fam = family.toLowerCase()

    if (fam.includes('aquatic') || fam.includes('marine') || fam.includes('sea')) {
      return 'bg-gradient-to-br from-sky-100 via-zinc-50 to-blue-50'
    }
    if (fam.includes('citrus') || fam.includes('aromatic') || fam.includes('fresh') || fam.includes('fougere')) {
      return 'bg-gradient-to-br from-emerald-50 via-zinc-50 to-teal-50/70'
    }
    if (fam.includes('floral') || fam.includes('fruity') || fam.includes('rose') || fam.includes('gourmand')) {
      return 'bg-gradient-to-br from-rose-100/80 via-zinc-50 to-pink-50'
    }
    if (fam.includes('amber') || fam.includes('oriental') || fam.includes('spicy') || fam.includes('vanilla') || fam.includes('leather')) {
      return 'bg-gradient-to-br from-amber-100 via-zinc-50 to-orange-50'
    }
    if (fam.includes('woody') || fam.includes('wood') || fam.includes('chypre') || fam.includes('cedar') || fam.includes('powdery')) {
      return 'bg-gradient-to-br from-stone-200/70 via-zinc-50 to-stone-100'
    }

    return 'bg-gradient-to-br from-amber-50 via-zinc-50 to-amber-100/40'
  }

  return (
    <div className={`min-h-screen transition-all duration-1000 ${getBgGradientClass(recommendation?.fragrance.family)}`}>
      <main className="mx-auto max-w-md px-6 py-12">
        {/* Header */}
        <header className="mb-10 text-center">
          <h1 className="text-3xl font-light tracking-tight text-amber-900">Sillage</h1>
          <p className="mt-1 text-sm text-amber-800">One fragrance for today</p>
        </header>

        {/* Weather Card */}
        <div className="mb-8 rounded-2xl bg-white/70 p-6 shadow-sm backdrop-blur-sm">
          {weather ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-amber-800">Now</p>
                <p className="text-4xl font-light text-amber-900">{Math.round(weather.temperature)}°</p>
                <p className="text-sm capitalize text-amber-800">{weather.condition}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium uppercase tracking-wider text-amber-800">Humidity</p>
                <p className="text-lg text-amber-900">{weather.humidity}%</p>
                <p className="text-xs text-amber-800">+6h: {Math.round(weather.forecastTemp)}°</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center py-4">
              {error ? (
                <div className="text-center">
                  <p className="text-sm text-red-600">{error}</p>
                  <button
                    onClick={handleRetryWeather}
                    className="mt-2 text-xs text-amber-800 underline hover:text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded"
                    aria-label="Retry loading weather data"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700" />
              )}
            </div>
          )}
        </div>

        {/* Wardrobe Status */}
        <div className="mb-8 text-center">
          <p className="text-sm text-amber-800">
            {ownedFragrances.length === 0 ? (
              <span>
                Your wardrobe is empty.{' '}
                <Link to="/wardrobe" className="text-amber-800 underline hover:text-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded">
                  Add fragrances
                </Link>
              </span>
            ) : (
              <span>{ownedFragrances.length} fragrance{ownedFragrances.length !== 1 ? 's' : ''} in your wardrobe</span>
            )}
          </p>
        </div>

        {/* Main Action */}
        <button
          onClick={handleRecommend}
          disabled={loading || ownedFragrances.length === 0}
          aria-label="Get fragrance recommendation for today"
          className="group relative w-full overflow-hidden rounded-full bg-amber-900 py-5 text-center font-medium text-white shadow-lg transition-all hover:bg-amber-800 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={`transition-opacity ${loading ? 'opacity-0' : 'opacity-100'}`}>
            {recommendation ? 'Recommend Another' : 'What Should I Wear Today?'}
          </span>
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            </div>
          )}
        </button>

        {/* Error Message */}
        {error && (
          <p className="mt-4 text-center text-sm text-red-600" role="alert">{error}</p>
        )}

        {/* Recommendation Result */}
        {recommendation && (
          <div className="mt-10 rounded-2xl bg-white p-6 shadow-lg">
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-amber-800">Today&apos;s Pick</p>
            <h2 className="text-2xl font-light text-amber-950">
              {recommendation.fragrance.name}
            </h2>
            <p className="text-sm text-amber-800">{recommendation.fragrance.brand}</p>

            <div className="my-4 h-px bg-amber-100" />

            <p className="text-sm leading-relaxed text-amber-800">
              {recommendation.reasoning}
              {recommendation.fallback ? <span> (fallback pick)</span> : null}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-800">
                {recommendation.fragrance.family}
              </span>
              {recommendation.fragrance.notes_top.slice(0, 2).map(note => (
                <span key={note} className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">
                  {note}
                </span>
              ))}
              {recommendation.fragrance.notes_heart.slice(0, 2).map(note => (
                <span key={note} className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">
                  {note}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="mt-12 flex justify-center gap-8 text-sm">
          <Link
            to="/wardrobe"
            className="text-amber-800 underline-offset-4 hover:text-amber-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded"
          >
            Wardrobe
          </Link>
        </nav>
      </main>
    </div>
  )
}
