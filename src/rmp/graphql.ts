// Thin client for RateMyProfessors' public GraphQL endpoint — the same API the
// site's own React frontend uses to load reviews. The Basic auth token is a
// public, hardcoded value shipped in RMP's frontend bundle ("test:test").
//
// This is called from the content script, so requests are same-origin and carry
// the user's existing session; it is not a bulk scraper.

import { legacyIdToNodeId } from './ids';

export const GRAPHQL_ENDPOINT = 'https://www.ratemyprofessors.com/graphql';
export const RMP_AUTH = 'Basic dGVzdDp0ZXN0';

/** Default page size for the ratings connection. */
const PAGE_SIZE = 50;

export const RATINGS_QUERY = /* GraphQL */ `
  query RmpPlusRatings($id: ID!, $count: Int!, $cursor: String) {
    node(id: $id) {
      __typename
      ... on Teacher {
        id
        legacyId
        firstName
        lastName
        department
        avgRating
        avgDifficulty
        numRatings
        wouldTakeAgainPercent
        school {
          name
        }
        ratings(first: $count, after: $cursor) {
          edges {
            cursor
            node {
              id
              legacyId
              comment
              class
              date
              clarityRating
              helpfulRating
              difficultyRating
              wouldTakeAgain
              grade
              attendanceMandatory
              textbookUse
              isForOnlineClass
              ratingTags
              thumbsUpTotal
              thumbsDownTotal
              flagStatus
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  }
`;

// --- Raw GraphQL response shapes ------------------------------------------

export interface RawRating {
  id?: string | null;
  legacyId?: number | null;
  comment?: string | null;
  class?: string | null;
  date?: string | null;
  clarityRating?: number | null;
  helpfulRating?: number | null;
  difficultyRating?: number | null;
  wouldTakeAgain?: number | boolean | null;
  grade?: string | null;
  attendanceMandatory?: string | null;
  textbookUse?: number | string | null;
  isForOnlineClass?: boolean | null;
  ratingTags?: string | null;
  thumbsUpTotal?: number | null;
  thumbsDownTotal?: number | null;
  flagStatus?: string | null;
}

export interface RawTeacher {
  __typename?: string;
  id?: string;
  legacyId?: number;
  firstName?: string;
  lastName?: string;
  department?: string | null;
  avgRating?: number | null;
  avgDifficulty?: number | null;
  numRatings?: number | null;
  wouldTakeAgainPercent?: number | null;
  school?: { name?: string | null } | null;
  ratings?: {
    edges?: Array<{ cursor?: string; node?: RawRating } | null> | null;
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } | null;
  } | null;
}

interface GraphqlResponse {
  data?: { node?: RawTeacher | null } | null;
  errors?: Array<{ message?: string }>;
}

export interface FetchProfessorOptions {
  maxReviews?: number;
  signal?: AbortSignal;
  /** Override for tests. */
  fetchImpl?: typeof fetch;
}

async function postRatings(
  nodeId: string,
  count: number,
  cursor: string | null,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<RawTeacher> {
  const res = await fetchImpl(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: RMP_AUTH,
    },
    body: JSON.stringify({ query: RATINGS_QUERY, variables: { id: nodeId, count, cursor } }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`RMP GraphQL HTTP ${res.status}`);
  }

  const json = (await res.json()) as GraphqlResponse;
  if (json.errors?.length) {
    throw new Error(`RMP GraphQL error: ${json.errors[0]?.message ?? 'unknown'}`);
  }
  const node = json.data?.node;
  if (!node || node.__typename !== 'Teacher') {
    throw new Error('RMP GraphQL: professor node not found');
  }
  return node;
}

/**
 * Fetch a professor's metadata and up to `maxReviews` ratings, paginating the
 * GraphQL ratings connection. Returns the raw teacher node with all collected
 * rating edges merged into `ratings.edges` (parse with {@link ./parse}).
 */
export async function fetchProfessorRaw(
  legacyId: number,
  { maxReviews = 100, signal, fetchImpl = fetch }: FetchProfessorOptions = {},
): Promise<RawTeacher> {
  const nodeId = legacyIdToNodeId(legacyId);
  const collected: Array<{ cursor?: string; node?: RawRating }> = [];
  let cursor: string | null = null;
  let teacher: RawTeacher | null = null;

  // Safety cap so a misbehaving endpoint can't loop forever.
  const maxPages = Math.ceil(maxReviews / PAGE_SIZE) + 1;

  for (let page = 0; page < maxPages; page++) {
    const remaining = maxReviews - collected.length;
    if (remaining <= 0) break;

    const node = await postRatings(
      nodeId,
      Math.min(PAGE_SIZE, remaining),
      cursor,
      fetchImpl,
      signal,
    );
    teacher ??= node;

    const edges = node.ratings?.edges?.filter((e): e is { cursor?: string; node?: RawRating } =>
      Boolean(e),
    );
    if (edges?.length) collected.push(...edges);

    const pageInfo = node.ratings?.pageInfo;
    if (!pageInfo?.hasNextPage || !pageInfo.endCursor) break;
    cursor = pageInfo.endCursor;
  }

  if (!teacher) throw new Error('RMP GraphQL: no data returned');
  teacher.ratings = { edges: collected.slice(0, maxReviews), pageInfo: { hasNextPage: false } };
  return teacher;
}
