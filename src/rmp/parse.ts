// Pure transforms from raw RMP GraphQL shapes to normalized domain types.
// Kept side-effect-free so they can be unit-tested against saved fixtures.

import type { ProfessorData, ProfessorMeta, Review } from '@/lib/types';
import type { RawRating, RawTeacher } from './graphql';
import { legacyIdToNodeId, nodeIdToLegacyId } from './ids';

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

/** Parse RMP's "2024-01-10 04:33:27 +0000 UTC" style dates into ISO, or null. */
export function parseRmpDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+UTC$/i, '').trim();
  const ms = Date.parse(cleaned) || Date.parse(cleaned.replace(' ', 'T'));
  if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  // Fall back to a leading YYYY-MM-DD if present.
  const ymd = /^(\d{4}-\d{2}-\d{2})/.exec(cleaned);
  return ymd ? new Date(`${ymd[1]}T00:00:00Z`).toISOString() : null;
}

function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && !Number.isNaN(value) ? value : null;
}

/** RMP encodes would-take-again as 1 / 0 / -1 / null, or sometimes a boolean. */
function parseWouldTakeAgain(value: RawRating['wouldTakeAgain']): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 1) return true;
  if (value === 0) return false;
  return null;
}

function parseAttendance(value: string | null | undefined): boolean | null {
  if (!value) return null;
  const v = value.toLowerCase();
  if (v.includes('non')) return false;
  if (v.includes('mandatory')) return true;
  return null;
}

function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/--|\|/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function meanOf(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (!present.length) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

/** Convert one raw rating node into a normalized {@link Review}. */
export function parseRating(raw: RawRating): Review {
  const clarity = num(raw.clarityRating);
  const helpfulness = num(raw.helpfulRating);
  return {
    id: raw.id ?? null,
    legacyId: num(raw.legacyId),
    comment: decodeEntities((raw.comment ?? '').trim()),
    className: raw.class?.trim() || null,
    date: parseRmpDate(raw.date),
    quality: meanOf([clarity, helpfulness]),
    clarity,
    helpfulness,
    difficulty: num(raw.difficultyRating),
    wouldTakeAgain: parseWouldTakeAgain(raw.wouldTakeAgain),
    grade: raw.grade?.trim() || null,
    tags: parseTags(raw.ratingTags),
    online: Boolean(raw.isForOnlineClass),
    attendanceMandatory: parseAttendance(raw.attendanceMandatory),
    thumbsUp: num(raw.thumbsUpTotal) ?? 0,
    thumbsDown: num(raw.thumbsDownTotal) ?? 0,
  };
}

/** Convert a raw teacher node (with collected ratings) into {@link ProfessorData}. */
export function parseTeacher(raw: RawTeacher): ProfessorData {
  const legacyId = num(raw.legacyId) ?? (raw.id ? nodeIdToLegacyId(raw.id) : null) ?? 0;

  const meta: ProfessorMeta = {
    legacyId,
    nodeId: raw.id ?? legacyIdToNodeId(legacyId),
    firstName: raw.firstName?.trim() ?? '',
    lastName: raw.lastName?.trim() ?? '',
    department: raw.department?.trim() || null,
    school: raw.school?.name?.trim() || null,
    avgRating: num(raw.avgRating),
    avgDifficulty: num(raw.avgDifficulty),
    numRatings: num(raw.numRatings) ?? 0,
    wouldTakeAgainPercent: num(raw.wouldTakeAgainPercent),
  };

  const reviews = (raw.ratings?.edges ?? [])
    .map((edge) => edge?.node)
    .filter((node): node is RawRating => Boolean(node))
    .map(parseRating);

  return { meta, reviews, source: 'graphql' };
}
