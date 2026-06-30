import { parseSummaryJson } from '@/prompt/schema';
import type { SummarizerProvider } from './types';
import { ProviderUnavailableError } from './types';
import { buildPrompt, describeHttpError, maxTokensFor } from './cloud-base';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

/** Google Gemini provider. Uses JSON response mode + defensive parsing. */
export const geminiProvider: SummarizerProvider = {
  id: 'gemini',

  availability: ({ apiKey }) => Promise.resolve(apiKey?.trim() ? 'available' : 'needs-key'),

  async summarize(payload, callbacks, signal) {
    const apiKey = payload.apiKey?.trim();
    if (!apiKey) throw new ProviderUnavailableError('gemini', 'needs-key');

    const { system, user } = buildPrompt(payload);
    const model = payload.options.model || 'gemini-1.5-flash';
    callbacks?.onProgress?.({ stage: 'summarizing' });

    const url = `${BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
          maxOutputTokens: maxTokensFor(payload.options.length),
        },
      }),
      signal,
    });

    if (!res.ok) throw new Error(`Gemini: ${await describeHttpError(res)}`);

    const data = (await res.json()) as GeminiResponse;
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    return parseSummaryJson(text);
  },
};
