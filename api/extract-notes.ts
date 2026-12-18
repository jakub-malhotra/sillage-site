import { z } from 'zod';
import type { IncomingMessage, ServerResponse } from 'node:http';

const ExtractedFragranceSchema = z.object({
  name: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  family: z.string().trim().min(1),
  notes_top: z.array(z.string().trim().min(1)),
  notes_heart: z.array(z.string().trim().min(1)),
  notes_base: z.array(z.string().trim().min(1)),
  best_seasons: z.array(z.enum(['spring', 'summer', 'autumn', 'winter'])).min(1),
  best_time: z.enum(['day', 'night', 'both']),
  longevity: z.enum(['poor', 'moderate', 'long', 'very_long']),
  sillage: z.enum(['intimate', 'moderate', 'heavy', 'enormous']),
});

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
    const { name } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Missing required parameter: name' });
    }

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'Groq API key not configured on Vercel server. Please add GROQ_API_KEY to your Vercel environment variables.' });
    }

    const prompt = `You are a fragrance note database. Look up the following fragrance and extract its details.

Fragrance to look up: "${name}"

If the fragrance is real, return its actual details. If the fragrance is fictional or unknown, use your expertise to guess reasonable notes and family based on the name.

Respond with ONLY a JSON object in this exact format (all lowercase values for best_seasons, best_time, longevity, sillage):
{
  "name": "Standardized Fragrance Name",
  "brand": "Standardized Brand/House Name",
  "family": "Fragrance Family (e.g., Woody, Floral, Fresh, Citrus, Oriental, Chypre, Gourmand, Leather)",
  "notes_top": ["note1", "note2", "note3"],
  "notes_heart": ["note1", "note2", "note3"],
  "notes_base": ["note1", "note2", "note3"],
  "best_seasons": ["spring", "summer", "autumn", "winter"],
  "best_time": "day", 
  "longevity": "moderate",
  "sillage": "moderate"
}

Constraints:
- "best_seasons" must only contain array values from: "spring", "summer", "autumn", "winter"
- "best_time" must be exactly one of: "day", "night", "both"
- "longevity" must be exactly one of: "poor", "moderate", "long", "very_long"
- "sillage" must be exactly one of: "intimate", "moderate", "heavy", "enormous"
- Do not output any markdown formatting (no backticks, no \`\`\`json blocks), just the raw JSON object.`;

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [
          { role: 'system', content: 'You are a fragrance database API. Return precise raw JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 2048,
        response_format: { type: 'json_object' }
      })
    });

    if (!groqRes.ok) {
      const errorText = await groqRes.text();
      return res.status(groqRes.status || 500).json({ error: errorText });
    }

    const groqData = await groqRes.json();
    const content = groqData.choices[0]?.message?.content;

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return res.status(502).json({
        error: 'The fragrance model returned invalid JSON. Please try again.',
        fallback: false,
      });
    }

    const validation = ExtractedFragranceSchema.safeParse(parsed);
    if (!validation.success) {
      return res.status(502).json({
        error: 'The fragrance model returned data that did not match the expected schema. Please try again.',
        fallback: false,
        issues: validation.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const result = validation.data;

    // Generate a unique id
    const cleanName = result.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const cleanBrand = result.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const id = `custom-${cleanBrand}-${cleanName}-${Date.now().toString().slice(-4)}`;

    const fragrance = {
      id,
      ...result,
      fallback: false,
    };

    return res.status(200).json(fragrance);

  } catch (err: any) {
    console.error('Error in extract-notes handler:', err);
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
