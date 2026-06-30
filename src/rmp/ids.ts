// Helpers for RateMyProfessors professor identifiers.
//
// RMP's GraphQL API addresses a professor by a base64 "relay node id" of the
// form base64("Teacher-<legacyId>"), while page URLs use the bare numeric
// legacyId (e.g. /professor/123456).

const TEACHER_NODE_RE = /^Teacher-(\d+)$/;

/** Encode a numeric legacy id into the GraphQL relay node id. */
export function legacyIdToNodeId(legacyId: number | string): string {
  return btoa(`Teacher-${legacyId}`);
}

/** Decode a relay node id back into its numeric legacy id, or null. */
export function nodeIdToLegacyId(nodeId: string): number | null {
  try {
    const match = TEACHER_NODE_RE.exec(atob(nodeId));
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

/**
 * Extract the professor legacyId from a RateMyProfessors URL.
 * Handles the modern `/professor/<id>` path and the legacy
 * `ShowRatings.jsp?tid=<id>` query form.
 */
export function extractLegacyIdFromUrl(url: string): number | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // Modern: /professor/123456  (older builds used /professor?tid=... too)
  const pathMatch = /\/professor\/(\d+)/.exec(parsed.pathname);
  if (pathMatch) return Number(pathMatch[1]);

  // Legacy: /ShowRatings.jsp?tid=123456
  const tid = parsed.searchParams.get('tid');
  if (tid && /^\d+$/.test(tid)) return Number(tid);

  return null;
}

/** True if the URL is a professor profile page on RateMyProfessors. */
export function isProfessorUrl(url: string): boolean {
  return extractLegacyIdFromUrl(url) !== null;
}
