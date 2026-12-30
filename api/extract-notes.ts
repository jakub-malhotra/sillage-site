import { EXTRACT_SYSTEM_PROMPT, buildExtractUserPrompt } from '../src/shared/prompt.js';
import { parseExtractedContent } from '../src/shared/recommendation.js';
import { ExtractNotesRequestSchema } from '../src/shared/schemas.js';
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
      rateLimitResult = await checkRateLimit(req.headers, 'extract-notes');
    } catch (err) {
      console.warn('[ratelimit] Redis check failed, failing open:', err);
      rateLimitResult = { allowed: true };
    }

    if (!rateLimitResult.allowed) {
      res.setHeader('Retry-After', String(rateLimitResult.retryAfterSeconds ?? 3600));
      return sendJson(res, 429, {
        error: 'Rate limit exceeded. You can look up notes 10 times per hour, please try again later.',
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

    const parsed = ExtractNotesRequestSchema.safeParse(body);
    if (!parsed.success) {
      return sendJson(res, 400, {
        error: 'Invalid extract-notes request.',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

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
          { role: 'system', content: EXTRACT_SYSTEM_PROMPT },
          { role: 'user', content: buildExtractUserPrompt(parsed.data) },
        ],
        temperature: 0.2,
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
      return sendJson(res, 502, { error: 'Fragrance lookup service unavailable. Please try again.' });
    }

    const groqData = await groqRes.json();
    const content = groqData.choices?.[0]?.message?.content;

    const result = parseExtractedContent(content);
    if (!result.success) {
      return sendJson(res, 502, {
        error: result.error,
        fallback: false,
        ...(result.issues ? { issues: result.issues } : {}),
      });
    }

    // Generate a unique id
    const cleanName = result.fragrance.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const cleanBrand = result.fragrance.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const id = `custom-${cleanBrand}-${cleanName}-${Date.now().toString().slice(-4)}`;

    const fragrance = {
      id,
      ...result.fragrance,
      fallback: false,
    };

    return sendJson(res, 200, fragrance);

  } catch (err) {
    console.error('Error in extract-notes handler:', err);
    return sendJson(res, 500, { error: 'Internal Server Error' });
  }
}
