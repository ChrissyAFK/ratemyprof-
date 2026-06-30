// Public entry point for review ingestion. Tries the GraphQL API first (the
// same call RMP's own frontend makes), then falls back to the embedded Relay
// store and finally a visible-comment scrape.

import type { ProfessorData, ProfessorMeta } from '@/lib/types';
import { fetchProfessorRaw } from './graphql';
import { legacyIdToNodeId } from './ids';
import { parseTeacher } from './parse';
import { readRelayStoreFromDocument, scrapeVisibleComments } from './dom-fallback';

export { extractLegacyIdFromUrl, isProfessorUrl, legacyIdToNodeId, nodeIdToLegacyId } from './ids';
export { computeStats, sortByDateDesc } from './stats';

export interface FetchProfessorDataOptions {
  maxReviews?: number;
  signal?: AbortSignal;
  /** Override network for tests. */
  fetchImpl?: typeof fetch;
}

function minimalMeta(legacyId: number): ProfessorMeta {
  return {
    legacyId,
    nodeId: legacyIdToNodeId(legacyId),
    firstName: '',
    lastName: '',
    department: null,
    school: null,
    avgRating: null,
    avgDifficulty: null,
    numRatings: 0,
    wouldTakeAgainPercent: null,
  };
}

/**
 * Load a professor's metadata and reviews. Resolves with whatever source
 * succeeds; throws only if every source fails to produce any reviews.
 */
export async function fetchProfessorData(
  legacyId: number,
  opts: FetchProfessorDataOptions = {},
): Promise<ProfessorData> {
  try {
    const raw = await fetchProfessorRaw(legacyId, opts);
    const data = parseTeacher(raw);
    if (data.reviews.length || data.meta.numRatings === 0) return data;
  } catch (err) {
    console.warn('[RateMyProf+] GraphQL fetch failed; trying DOM fallback.', err);
  }

  if (typeof document !== 'undefined') {
    const fromStore = readRelayStoreFromDocument(document, legacyId);
    if (fromStore?.reviews.length) return fromStore;

    const comments = scrapeVisibleComments(document);
    if (comments.length) return { meta: minimalMeta(legacyId), reviews: comments, source: 'dom' };
  }

  throw new Error('Could not load reviews for this professor.');
}
