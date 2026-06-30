// Pure settings defaults + merge logic. Kept free of `webextension-polyfill`
// (which throws when imported outside an extension) so it is safe to use in
// unit tests and any context.

import type { SectionKey, Settings } from './types';

export const ALL_SECTIONS: SectionKey[] = [
  'tldr',
  'pros',
  'cons',
  'teachingStyle',
  'difficulty',
  'tips',
  'bestFor',
  'sentiment',
  'tags',
];

export const DEFAULT_SETTINGS: Settings = {
  provider: 'auto',
  models: {
    anthropic: 'claude-haiku-4-5',
    openai: 'gpt-4o-mini',
    gemini: 'gemini-1.5-flash',
  },
  apiKeys: { anthropic: '', openai: '', gemini: '' },
  length: 'medium',
  tone: 'neutral',
  sections: Object.fromEntries(ALL_SECTIONS.map((s) => [s, true])) as Record<SectionKey, boolean>,
  maxReviews: 60,
  recencyWeighting: true,
  autoRun: true,
  cacheTtlHours: 24 * 7,
};

/** Overlay a stored (possibly partial / outdated) settings object on defaults. */
export function mergeSettings(partial: Partial<Settings> | undefined | null): Settings {
  if (!partial) return structuredClone(DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    models: { ...DEFAULT_SETTINGS.models, ...partial.models },
    apiKeys: { ...DEFAULT_SETTINGS.apiKeys, ...partial.apiKeys },
    sections: { ...DEFAULT_SETTINGS.sections, ...partial.sections },
  };
}
