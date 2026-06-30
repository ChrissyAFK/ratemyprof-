// Summary cache in chrome.storage.local. The key encodes everything that
// affects generation (professor, review count, provider/model, and prompt-
// shaping settings) so a changed review count or setting naturally misses and
// re-summarizes; a TTL bounds staleness and an entry cap bounds size.

import browser from 'webextension-polyfill';
import type { ConcreteProviderId, SummaryResult } from '@/lib/types';

export { buildCacheKey } from './cache-key';
export type { CacheKeyParts } from './cache-key';

const CACHE_STORE = 'summaryCache';
const MAX_ENTRIES = 100;
const HOUR_MS = 60 * 60 * 1000;

interface CacheEntry {
  result: SummaryResult;
  providerId: ConcreteProviderId;
  createdAt: number;
}

type CacheMap = Record<string, CacheEntry>;

async function readCache(): Promise<CacheMap> {
  const stored = await browser.storage.local.get(CACHE_STORE);
  return (stored[CACHE_STORE] as CacheMap | undefined) ?? {};
}

export async function getCachedSummary(key: string, ttlHours: number): Promise<CacheEntry | null> {
  const entry = (await readCache())[key];
  if (!entry) return null;
  if (ttlHours > 0 && Date.now() - entry.createdAt > ttlHours * HOUR_MS) return null;
  return entry;
}

export async function setCachedSummary(
  key: string,
  providerId: ConcreteProviderId,
  result: SummaryResult,
): Promise<void> {
  const map = await readCache();
  map[key] = { result, providerId, createdAt: Date.now() };

  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].createdAt - map[b].createdAt)
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }

  await browser.storage.local.set({ [CACHE_STORE]: map });
}

export async function clearSummaryCache(): Promise<void> {
  await browser.storage.local.remove(CACHE_STORE);
}
