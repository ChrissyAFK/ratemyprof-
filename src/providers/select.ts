// Pure provider-selection logic. Kept separate from the registry so it can be
// unit-tested without importing the provider implementations (which reference
// DOM-only or network APIs).

import type { ConcreteProviderId, Settings } from '@/lib/types';

export const CLOUD_PROVIDERS = ['anthropic', 'openai', 'gemini'] as const;
export type CloudProviderId = (typeof CLOUD_PROVIDERS)[number];

export interface ResolveContext {
  /** Whether the on-device Chrome AI is usable in this browser/session. */
  chromeAvailable: boolean;
}

export function providerHasKey(settings: Settings, id: CloudProviderId): boolean {
  return Boolean(settings.apiKeys[id]?.trim());
}

/**
 * Resolve the concrete provider to use. Explicit choices are honored as-is (so
 * the UI can surface a provider-specific "needs key" state); "auto" prefers the
 * on-device model and otherwise the first cloud provider that has a key.
 */
export function resolveProviderId(
  settings: Settings,
  ctx: ResolveContext,
): ConcreteProviderId | null {
  if (settings.provider !== 'auto') return settings.provider;
  if (ctx.chromeAvailable) return 'chrome';
  return CLOUD_PROVIDERS.find((id) => providerHasKey(settings, id)) ?? null;
}
