import { EXTRACT_SYSTEM_PROMPT, buildExtractUserPrompt } from '../src/shared/prompt.js';
import { parseExtractedContent } from '../src/shared/recommendation.js';
import { ExtractNotesRequestSchema } from '../src/shared/schemas.js';
import { checkRateLimit } from '../src/server/ratelimit.js';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface ExtendedRequest extends IncomingMessage {
  body?: any;
}

interface ExtendedResponse extends ServerResponse {
  status: (statusCode: number) => ExtendedResponse;
  json: (body: any) => void;
  send: (body: any) => void;
}

export default async function handler(req: ExtendedRequest, res: ExtendedResponse) {
  if (req.method !== 'POST') {
    return res.status(405).send('Method Not Allowed');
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
      return res.status(429).json({
        error: 'Rate limit exceeded. You can search with AI 10 times per hour, please try again later.',
      });
    }

    let body: unknown = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'Request body must be valid JSON.' });
      }
    }

    const parsed = ExtractNotesRequestSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid extract-notes request.',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'Groq API key not configured on server.' });
    }

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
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

    if (!groqRes.ok) {
      console.error('Groq API error:', groqRes.status);
      if (groqRes.status === 429) {
        return res.status(429).json({ error: 'Rate limit exceeded. Please try again later.' });
      }
      return res.status(502).json({ error: 'Fragrance lookup service unavailable. Please try again.' });
    }

    const groqData = await groqRes.json();
    const content = groqData.choices[0]?.message?.content;

    const result = parseExtractedContent(content);
    if (!result.success) {
      return res.status(502).json({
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

    return res.status(200).json(fragrance);

  } catch (err: any) {
    console.error('Error in extract-notes handler:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
