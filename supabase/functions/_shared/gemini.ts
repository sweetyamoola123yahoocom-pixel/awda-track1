// Calls Gemini with a prompt + photos and asks for JSON back.
// The key and model name come from Edge Function secrets — never from the app or git.
import { toBase64 } from './server.ts';

export class GeminiError extends Error {}

export async function askGeminiJson<T>(
  prompt: string,
  photos: Uint8Array[],
  schema: Record<string, unknown>,
): Promise<T> {
  const key = Deno.env.get('GEMINI_API_KEY');
  const model = Deno.env.get('GEMINI_MODEL');
  if (!key || !model) throw new GeminiError('GEMINI_API_KEY or GEMINI_MODEL secret is not set');

  const parts: Record<string, unknown>[] = [{ text: prompt }];
  for (const p of photos) parts.push({ inline_data: { mime_type: 'image/jpeg', data: toBase64(p) } });

  const call = (generationConfig: Record<string, unknown>) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig }),
    });

  // Preferred: strict JSON schema. If this model/API version rejects the field,
  // fall back to plain JSON mode (the prompt also spells out the fields).
  let res = await call({ responseMimeType: 'application/json', responseJsonSchema: schema });
  if (res.status === 400) {
    const detail = await res.text();
    console.warn('Gemini rejected schema config, retrying in JSON mode:', detail.slice(0, 300));
    res = await call({ responseMimeType: 'application/json' });
  }
  if (!res.ok) throw new GeminiError(`Gemini ${res.status}: ${(await res.text()).slice(0, 500)}`);

  const data = await res.json();
  const text: string = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
    .map((p: { text: string }) => p.text)
    .join('');
  if (!text) throw new GeminiError(`Gemini returned no text (finish: ${data.candidates?.[0]?.finishReason ?? 'unknown'})`);
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as T;
  } catch {
    throw new GeminiError(`Gemini returned invalid JSON: ${text.slice(0, 200)}`);
  }
}
