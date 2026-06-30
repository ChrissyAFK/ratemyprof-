import type { SummarizerProvider } from './types';
import type { CloudProviderId } from './select';
import { anthropicProvider } from './anthropic';
import { openaiProvider } from './openai';
import { geminiProvider } from './gemini';

const CLOUD_PROVIDERS: Record<CloudProviderId, SummarizerProvider> = {
  anthropic: anthropicProvider,
  openai: openaiProvider,
  gemini: geminiProvider,
};

export function getCloudProvider(id: CloudProviderId): SummarizerProvider {
  return CLOUD_PROVIDERS[id];
}
