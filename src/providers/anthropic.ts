import { SUMMARY_SCHEMA, coerceSummaryResult } from '@/prompt/schema';
import type { SummarizerProvider } from './types';
import { ProviderUnavailableError } from './types';
import { buildPrompt, describeHttpError, maxTokensFor } from './cloud-base';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';

interface AnthropicResponse {
  content?: Array<{ type: string; input?: unknown }>;
}

/** Claude provider. Uses tool-use to force the structured JSON summary. */
export const anthropicProvider: SummarizerProvider = {
  id: 'anthropic',

  availability: ({ apiKey }) => Promise.resolve(apiKey?.trim() ? 'available' : 'needs-key'),

  async summarize(payload, callbacks, signal) {
    const apiKey = payload.apiKey?.trim();
    if (!apiKey) throw new ProviderUnavailableError('anthropic', 'needs-key');

    const { system, user } = buildPrompt(payload);
    callbacks?.onProgress?.({ stage: 'summarizing' });

    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: payload.options.model || 'claude-haiku-4-5',
        max_tokens: maxTokensFor(payload.options.length),
        system,
        messages: [{ role: 'user', content: user }],
        tools: [
          {
            name: 'emit_summary',
            description: 'Return the structured professor-review summary.',
            input_schema: SUMMARY_SCHEMA,
          },
        ],
        tool_choice: { type: 'tool', name: 'emit_summary' },
      }),
      signal,
    });

    if (!res.ok) throw new Error(`Claude: ${await describeHttpError(res)}`);

    const data = (await res.json()) as AnthropicResponse;
    const tool = data.content?.find((block) => block.type === 'tool_use');
    return coerceSummaryResult(tool?.input ?? {});
  },
};
