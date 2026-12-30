import { useCallback, useEffect, useState } from 'react'

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  validate?: (raw: unknown) => T,
): [T, (value: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue
    try {
      const item = window.localStorage.getItem(key)
      if (!item) return initialValue
      const parsed: unknown = JSON.parse(item)
      return validate ? validate(parsed) : (parsed as T)
    } catch {
      return initialValue
    }
  })

  // Sync state when localStorage changes (e.g. from another tab or update)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === key && event.newValue !== null) {
        try {
          const parsed: unknown = JSON.parse(event.newValue)
          setStoredValue(validate ? validate(parsed) : (parsed as T))
        } catch {
          // Ignore parse errors on external change
        }
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => {
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [key, validate])

  const setValue = useCallback((value: T | ((prev: T) => T)) => {
    try {
      setStoredValue(prev => {
        const valueToStore = value instanceof Function ? value(prev) : value
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(key, JSON.stringify(valueToStore))
        }
        return valueToStore
      })
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error writing to localStorage:', error)
      }
    }
  }, [key])

  return [storedValue, setValue]
}
