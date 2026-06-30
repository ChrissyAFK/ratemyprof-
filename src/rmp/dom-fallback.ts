// Best-effort fallback for when the GraphQL endpoint is unavailable or its
// schema has drifted. RMP is a Relay app, so the most reliable non-API source
// is the embedded Relay store (a flat map of normalized records); we also keep
// a minimal visible-comment scrape as a last resort.
//
// The pure `parseRelayStore` does the real work and is unit-testable; the
// document readers are thin and defensive.

import type { ProfessorData, Review } from '@/lib/types';
import type { RawRating, RawTeacher } from './graphql';
import { parseTeacher } from './parse';

type RelayRecord = Record<string, unknown> & { __typename?: string };
type RelayStore = Record<string, RelayRecord>;

/**
 * Build {@link ProfessorData} from a parsed Relay store object by collecting
 * all `Rating` records and the matching `Teacher` record.
 */
export function parseRelayStore(store: unknown, legacyId?: number): ProfessorData | null {
  if (!store || typeof store !== 'object') return null;
  const records = Object.values(store as RelayStore).filter(
    (r): r is RelayRecord => Boolean(r) && typeof r === 'object',
  );

  const ratings = records.filter((r) => r.__typename === 'Rating') as RawRating[];
  const teachers = records.filter((r) => r.__typename === 'Teacher') as RawTeacher[];
  if (!teachers.length) return null;

  const teacher =
    (legacyId != null && teachers.find((t) => t.legacyId === legacyId)) || teachers[0];

  const raw: RawTeacher = {
    ...teacher,
    __typename: 'Teacher',
    ratings: { edges: ratings.map((node) => ({ node })), pageInfo: { hasNextPage: false } },
  };

  const data = parseTeacher(raw);
  return { ...data, source: 'dom' };
}

/** Attempt to locate and parse the Relay store embedded in the document. */
export function readRelayStoreFromDocument(doc: Document, legacyId?: number): ProfessorData | null {
  for (const script of Array.from(doc.querySelectorAll('script'))) {
    const text = script.textContent ?? '';
    const anchor = text.indexOf('__RELAY_STORE__');
    const hasInlineStore = anchor === -1 && text.includes('__typename') && text.includes('Rating');
    if (anchor === -1 && !hasInlineStore) continue;

    const candidate = extractBalancedObject(text, text.indexOf('{', anchor === -1 ? 0 : anchor));
    if (!candidate) continue;

    try {
      const parsed = parseRelayStore(JSON.parse(candidate), legacyId);
      if (parsed && parsed.reviews.length) return parsed;
    } catch {
      // try the next script
    }
  }
  return null;
}

/**
 * Extract the first balanced `{ ... }` object starting at `start`, correctly
 * ignoring braces that appear inside JSON string literals.
 */
function extractBalancedObject(text: string, start: number): string | null {
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}' && --depth === 0) {
      return text.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Last-resort scrape of visible review comments. Returns reviews with only a
 * comment (no structured ratings), which still lets the model summarize themes.
 */
export function scrapeVisibleComments(doc: Document): Review[] {
  const nodes = doc.querySelectorAll<HTMLElement>(
    '[class*="Comments__StyledComments"], [data-testid="comment"]',
  );
  const reviews: Review[] = [];
  nodes.forEach((el) => {
    const comment = el.textContent?.trim();
    if (comment && comment.length > 8) {
      reviews.push({
        id: null,
        legacyId: null,
        comment,
        className: null,
        date: null,
        quality: null,
        clarity: null,
        helpfulness: null,
        difficulty: null,
        wouldTakeAgain: null,
        grade: null,
        tags: [],
        online: false,
        attendanceMandatory: null,
        thumbsUp: 0,
        thumbsDown: 0,
      });
    }
  });
  return reviews;
}
