import { RECOMMEND_SYSTEM_PROMPT, buildRecommendUserPrompt } from '../src/shared/prompt.js';
import { parseRecommendationContent } from '../src/shared/recommendation.js';
import { RecommendRequestSchema } from '../src/shared/schemas.js';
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
      rateLimitResult = await checkRateLimit(req.headers, 'recommend');
    } catch (err) {
      console.warn('[ratelimit] Redis check failed, failing open:', err);
      rateLimitResult = { allowed: true };
    }

    if (!rateLimitResult.allowed) {
      res.setHeader('Retry-After', String(rateLimitResult.retryAfterSeconds ?? 3600));
      return res.status(429).json({
        error: 'Rate limit exceeded. You can request 10 recommendations per hour, please try again later.',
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

    const parsed = RecommendRequestSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({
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
          { role: 'system', content: RECOMMEND_SYSTEM_PROMPT },
          { role: 'user', content: buildRecommendUserPrompt(parsed.data) },
        ],
        temperature: 0.5,
        max_tokens: 2048,
        response_format: { type: 'json_object' }
      })
    });

    if (!groqRes.ok) {
      console.error('Groq API error:', groqRes.status);
      if (groqRes.status === 429) {
        return res.status(429).json({ error: 'Rate limit exceeded. Please try again later.' });
      }
      return res.status(502).json({ error: 'Recommendation service unavailable. Please try again.' });
    }

    const groqData = await groqRes.json();
    const content = groqData.choices[0]?.message?.content;

    return res.status(200).json(parseRecommendationContent(content, fragrances));

  } catch (err: any) {
    console.error('Error in recommendation handler:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
