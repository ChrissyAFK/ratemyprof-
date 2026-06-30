import { describe, it, expect } from 'vitest';
import { providerHasKey, resolveProviderId } from './select';
import { DEFAULT_SETTINGS } from '@/lib/settings-defaults';
import type { Settings } from '@/lib/types';

function settings(
  patch: Partial<Omit<Settings, 'apiKeys'>> & { apiKeys?: Partial<Settings['apiKeys']> },
): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...patch,
    apiKeys: { ...DEFAULT_SETTINGS.apiKeys, ...patch.apiKeys },
  };
}

describe('providerHasKey', () => {
  it('treats blank/whitespace keys as missing', () => {
    expect(providerHasKey(settings({ apiKeys: { anthropic: 'sk-x' } }), 'anthropic')).toBe(true);
    expect(providerHasKey(settings({ apiKeys: { anthropic: '   ' } }), 'anthropic')).toBe(false);
    expect(providerHasKey(settings({}), 'openai')).toBe(false);
  });
});

describe('resolveProviderId', () => {
  it('honors an explicit provider regardless of availability', () => {
    expect(resolveProviderId(settings({ provider: 'anthropic' }), { chromeAvailable: false })).toBe(
      'anthropic',
    );
    expect(resolveProviderId(settings({ provider: 'chrome' }), { chromeAvailable: false })).toBe(
      'chrome',
    );
  });

  it('auto prefers on-device Chrome when available', () => {
    expect(
      resolveProviderId(settings({ provider: 'auto', apiKeys: { openai: 'k' } }), {
        chromeAvailable: true,
      }),
    ).toBe('chrome');
  });

  it('auto falls back to the first cloud provider with a key', () => {
    expect(
      resolveProviderId(settings({ provider: 'auto', apiKeys: { openai: 'k' } }), {
        chromeAvailable: false,
      }),
    ).toBe('openai');
  });

  it('auto returns null when nothing is configured', () => {
    expect(
      resolveProviderId(settings({ provider: 'auto' }), { chromeAvailable: false }),
    ).toBeNull();
  });
});
