import { RECOMMEND_SYSTEM_PROMPT, buildRecommendUserPrompt } from '../src/shared/prompt.js';
import { parseRecommendationContent } from '../src/shared/recommendation.js';
import { RecommendRequestSchema } from '../src/shared/schemas.js';
import { checkRateLimit } from '../src/server/ratelimit.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function sendJson(res: VercelResponse, status: number, body: unknown) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  try {
    let rateLimitResult: { allowed: boolean; retryAfterSeconds?: number };
    try {
      rateLimitResult = await checkRateLimit(req.headers, 'recommend');
    } catch (err) {
      console.warn('[ratelimit] Redis check failed, failing open:', err);
      rateLimitResult = { allowed: true };
    }

    if (!rateLimitResult.allowed) {
      res.setHeader('Retry-After', String(rateLimitResult.retryAfterSeconds ?? 3600));
      return sendJson(res, 429, {
        error: 'Rate limit exceeded. You can request 10 recommendations per hour, please try again later.',
      });
    }

    let body: unknown = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return sendJson(res, 400, { error: 'Request body must be valid JSON.' });
      }
    }

    const parsed = RecommendRequestSchema.safeParse(body);
    if (!parsed.success) {
      return sendJson(res, 400, {
        error: 'Invalid recommendation request.',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const { fragrances } = parsed.data;

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return sendJson(res, 500, { error: 'Groq API key not configured on server.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    let groqRes: Response;
    try {
      groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      signal: controller.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [
          { role: 'system', content: RECOMMEND_SYSTEM_PROMPT },
          { role: 'user', content: buildRecommendUserPrompt(parsed.data) },
        ],
        temperature: 0.5,
        max_tokens: 2048,
        response_format: { type: 'json_object' }
      })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!groqRes.ok) {
      console.error('Groq API error:', groqRes.status);
      if (groqRes.status === 429) {
        return sendJson(res, 429, { error: 'Rate limit exceeded. Please try again later.' });
      }
      return sendJson(res, 502, { error: 'Recommendation service unavailable. Please try again.' });
    }

    const groqData = await groqRes.json();
    const content = groqData.choices?.[0]?.message?.content;

    return sendJson(res, 200, parseRecommendationContent(content, fragrances));

  } catch (err) {
    console.error('Error in recommendation handler:', err);
    return sendJson(res, 500, { error: 'Internal Server Error' });
  }
}
