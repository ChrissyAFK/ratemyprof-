import { describe, it, expect } from 'vitest';
import { buildCacheKey, type CacheKeyParts } from './cache-key';

const base: CacheKeyParts = {
  legacyId: 1,
  reviewCount: 10,
  providerId: 'chrome',
  length: 'medium',
  tone: 'neutral',
  maxReviews: 60,
  recencyWeighting: true,
};

describe('buildCacheKey', () => {
  it('is stable for identical inputs', () => {
    expect(buildCacheKey(base)).toBe(buildCacheKey({ ...base }));
  });

  it('changes when the review count changes (new reviews invalidate)', () => {
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, reviewCount: 11 }));
  });

  it('changes with provider, model, and prompt-shaping settings', () => {
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, providerId: 'openai' }));
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, model: 'gpt-4o' }));
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, length: 'short' }));
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, recencyWeighting: false }));
  });

  it('distinguishes a course filter', () => {
    expect(buildCacheKey(base)).not.toBe(buildCacheKey({ ...base, courseFilter: 'CS101' }));
  });
});
