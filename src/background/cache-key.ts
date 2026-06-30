// Pure cache-key construction (no storage import), so it can be unit-tested.

import type { ConcreteProviderId } from '@/lib/types';

export interface CacheKeyParts {
  legacyId: number;
  reviewCount: number;
  providerId: ConcreteProviderId;
  model?: string;
  length: string;
  tone: string;
  maxReviews: number;
  recencyWeighting: boolean;
  courseFilter?: string | null;
}

/**
 * Deterministic cache key. Encodes everything that changes generation; a new
 * `reviewCount` (more reviews) or any prompt-shaping setting naturally misses.
 * Display-only settings (which sections to show) are intentionally excluded.
 */
export function buildCacheKey(p: CacheKeyParts): string {
  return [
    p.legacyId,
    p.reviewCount,
    p.providerId,
    p.model ?? 'default',
    p.length,
    p.tone,
    p.maxReviews,
    p.recencyWeighting ? 'recency' : 'helpful',
    p.courseFilter ?? '',
  ].join('|');
}
