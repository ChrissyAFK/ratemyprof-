import { parseSummaryJson } from '@/prompt/schema';
import type { SummarizerProvider } from './types';
import { ProviderUnavailableError } from './types';
import { buildPrompt, describeHttpError, maxTokensFor } from './cloud-base';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

interface OpenAiResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

/** OpenAI provider. Uses JSON mode + defensive parsing of the structured result. */
export const openaiProvider: SummarizerProvider = {
  id: 'openai',

  availability: ({ apiKey }) => Promise.resolve(apiKey?.trim() ? 'available' : 'needs-key'),

  async summarize(payload, callbacks, signal) {
    const apiKey = payload.apiKey?.trim();
    if (!apiKey) throw new ProviderUnavailableError('openai', 'needs-key');

    const { system, user } = buildPrompt(payload);
    callbacks?.onProgress?.({ stage: 'summarizing' });

    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: payload.options.model || 'gpt-4o-mini',
        max_tokens: maxTokensFor(payload.options.length),
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal,
    });

    if (!res.ok) throw new Error(`OpenAI: ${await describeHttpError(res)}`);

    const data = (await res.json()) as OpenAiResponse;
    return parseSummaryJson(data.choices?.[0]?.message?.content ?? '');
  },
};
