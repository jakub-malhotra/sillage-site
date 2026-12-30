import { Link, createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import type { FragranceData } from '~/lib/fragrances'
import { useLocalStorage } from '~/hooks/useLocalStorage'
import { MY_FRAGRANCES } from '~/lib/fragrances'
import { parseCollection } from '~/lib/collection'

export const Route = createFileRoute('/wardrobe')({
  head: () => ({
    meta: [
      { title: 'Wardrobe | Sillage' },
      {
        name: 'description',
        content: 'Your fragrance collection, saved in your browser.',
      },
      { property: 'og:title', content: 'Wardrobe | Sillage' },
      {
        property: 'og:description',
        content: 'Your fragrance collection, saved in your browser.',
      },
      { property: 'og:image', content: 'https://sillage-flax-kappa.vercel.app/og-image.png' },
      { property: 'og:url', content: 'https://sillage-flax-kappa.vercel.app/wardrobe' },
    ],
  }),
  component: Wardrobe,
})

function Wardrobe() {
  const [myCollection, setMyCollection] = useLocalStorage('myCollection', [], parseCollection)
  const [searchQuery, setSearchQuery] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)

  const myFragrances = myCollection

  // Filter hardcoded fragrances by search query
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return []
    const query = searchQuery.toLowerCase()
    return MY_FRAGRANCES.filter(
      f =>
        (f.name.toLowerCase().includes(query) || f.brand.toLowerCase().includes(query)) &&
        !myFragrances.some(myF => myF.id === f.id)
    ).slice(0, 5)
  }, [searchQuery, myFragrances])

  const addToCollection = (fragrance: FragranceData) => {
    if (myFragrances.some(f => f.id === fragrance.id)) return
    setMyCollection(prev => parseCollection([...prev, fragrance]))
    setSearchQuery('')
    setExtractError(null)
  }

  const handleExtractNotes = async () => {
    if (!searchQuery.trim()) return
    setExtracting(true)
    setExtractError(null)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 25000)
    try {
      const response = await fetch('/api/extract-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: searchQuery }),
        signal: controller.signal,
      })

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error || `HTTP error! status: ${response.status}`)
      }

      let fragrance: FragranceData
      try {
        fragrance = await response.json()
      } catch {
        throw new Error('The lookup came back unreadable. Please try again.')
      }
      addToCollection(fragrance)
    } catch (err) {
      setExtractError(
        err instanceof Error && err.name === 'AbortError'
          ? 'The lookup timed out. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Failed to look up fragrance notes',
      )
    } finally {
      clearTimeout(timeout)
      setExtracting(false)
    }
  }

  const removeFromCollection = (id: string) => {
    setMyCollection(prev => prev.filter(f => f.id !== id))
  }

  return (
    <div className="min-h-screen bg-amber-50">
      <main className="safe-area-top safe-area-bottom mx-auto max-w-md px-6 py-12">
        {/* Header */}
        <header className="mb-8">
          <Link to="/" className="inline-flex min-h-[44px] items-center text-sm text-amber-800 hover:text-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded">
            ← Back to Home
          </Link>
          <h1 className="mt-4 text-3xl font-light tracking-tight text-amber-900">Wardrobe</h1>
          <p className="text-sm text-amber-800">{myFragrances.length} fragrance{myFragrances.length !== 1 ? 's' : ''} in your collection</p>
        </header>

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <input
              id="fragrance-search"
              name="fragrance-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search fragrances..."
              aria-label="Search fragrances to add to collection"
              className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-4 py-3 pr-12 text-base outline-none transition-all focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search text"
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-amber-800 hover:text-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded"
              >
                ×
              </button>
            )}
          </div>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="mt-2 overflow-hidden rounded-xl border border-amber-100 bg-white shadow-sm">
              {searchResults.map((fragrance) => (
                <button
                  key={fragrance.id}
                  onClick={() => addToCollection(fragrance)}
                  aria-label={`Add ${fragrance.name} by ${fragrance.brand} to collection`}
                  className="flex min-h-[44px] w-full items-center justify-between border-b border-amber-50 px-4 py-3 text-left last:border-0 hover:bg-amber-50 focus:outline-none focus:bg-amber-50"
                >
                  <div>
                    <p className="text-sm font-medium text-amber-900">{fragrance.name}</p>
                    <p className="text-xs text-amber-800">{fragrance.brand}</p>
                    <p className="text-xs text-amber-800">{fragrance.family}</p>
                  </div>
                  <span className="text-lg text-amber-800">+</span>
                </button>
              ))}
            </div>
          )}

          {searchQuery.trim() && searchResults.length === 0 && (
            <p className="mt-3 text-center text-sm text-amber-800">No matches found in standard library.</p>
          )}

          {searchQuery.trim() && (
            <div className="mt-3">
              <button
                onClick={handleExtractNotes}
                disabled={extracting}
                aria-label={`Look up notes for ${searchQuery}`}
                className="min-h-[44px] w-full rounded-xl bg-amber-900 py-3 text-center text-sm font-medium text-white shadow-sm transition-all hover:bg-amber-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {extracting ? 'Looking up notes...' : `Look up notes for "${searchQuery}"`}
              </button>
              {extractError && (
                <p className="mt-2 text-center text-xs text-red-600" role="alert">{extractError}</p>
              )}
            </div>
          )}
        </div>

        {/* My Collection */}
        {myFragrances.length === 0 ? (
          <div className="rounded-xl border border-dashed border-amber-300 bg-amber-100/50 py-12 text-center">
            <p className="text-amber-800">Your collection is empty</p>
            <p className="mt-1 text-sm text-amber-800">Search above to add fragrances</p>
          </div>
        ) : (
          <div>
            <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-amber-800">
              My Collection
            </h2>
            <div className="grid gap-3">
              {myFragrances.map((fragrance) => (
                <div
                  key={fragrance.id}
                  className="flex items-start justify-between rounded-xl bg-white p-4 shadow-sm"
                >
                  <div className="flex-1">
                    <h3 className="font-medium text-amber-950">{fragrance.name}</h3>
                    <p className="text-sm text-amber-800">{fragrance.brand}</p>
                    <p className="mt-1 text-xs text-amber-800">{fragrance.family}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {fragrance.notes_top.slice(0, 2).map((note) => (
                        <span key={note} className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                          {note}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => removeFromCollection(fragrance.id)}
                    className="ml-3 flex h-11 w-11 items-center justify-center rounded-full p-2 text-amber-800 transition-colors hover:bg-amber-50 hover:text-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800"
                    aria-label={`Remove ${fragrance.name} from collection`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
