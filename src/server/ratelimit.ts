import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

export interface RateLimitResult {
  allowed: boolean
  bypassed?: boolean
  retryAfterSeconds?: number
}

const cachedLimiters = new Map<string, Ratelimit>()
let warnedMissingConfig = false

function getRateLimiter(bucket: string): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true
      console.warn(
        '[ratelimit] UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN is unset, bypassing rate limiting in local mode (fail-open).',
      )
    }
    return null
  }

  let limiter = cachedLimiters.get(bucket)
  if (!limiter) {
    const redis = new Redis({ url, token })
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '1 h'),
      prefix: `sillage:${bucket}`,
    })
    cachedLimiters.set(bucket, limiter)
  }

  return limiter
}

export function extractClientIp(
  headers: Record<string, string | Array<string> | undefined>,
): string {
  const rawForwarded = headers['x-forwarded-for'] ?? headers['X-Forwarded-For']
  const forwarded = Array.isArray(rawForwarded)
    ? rawForwarded[0]
    : rawForwarded
  if (forwarded && forwarded.trim().length > 0) {
    const firstHop = forwarded.split(',')[0]?.trim()
    if (firstHop) return firstHop
  }

  const rawRealIp = headers['x-real-ip'] ?? headers['X-Real-Ip']
  const realIp = Array.isArray(rawRealIp) ? rawRealIp[0] : rawRealIp
  if (realIp && realIp.trim().length > 0) {
    return realIp.trim()
  }

  return 'anonymous'
}

/**
 * 10 requests/hour per IP per bucket ('recommend' / 'extract-notes').
 * Fails open with a warning when Upstash env vars are unset locally.
 */
export async function checkRateLimit(
  headers: Record<string, string | Array<string> | undefined>,
  bucket: string,
): Promise<RateLimitResult> {
  const limiter = getRateLimiter(bucket)
  if (!limiter) {
    return { allowed: true, bypassed: true }
  }

  const ip = extractClientIp(headers)
  const result = await limiter.limit(ip)

  if (result.success) {
    return { allowed: true }
  }

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((result.reset - Date.now()) / 1000),
  )
  return { allowed: false, retryAfterSeconds }
}
