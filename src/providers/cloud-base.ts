// Shared helpers for the cloud providers. These run in the background service
// worker, where the extension's host_permissions allow cross-origin requests to
// the provider APIs (so CORS does not apply and keys never touch the page).

import type { SummarizeOptions } from '@/lib/types';
import { SYSTEM_CONTEXT, buildUserPrompt } from '@/prompt/template';
import type { SummarizePayload } from './types';

export function buildPrompt(payload: SummarizePayload): { system: string; user: string } {
  return { system: SYSTEM_CONTEXT, user: buildUserPrompt(payload.input, payload.options) };
}

export function maxTokensFor(length: SummarizeOptions['length']): number {
  if (length === 'long') return 1300;
  if (length === 'short') return 650;
  return 950;
}

/** Turn a non-OK API response into a concise, user-facing error message. */
export async function describeHttpError(res: Response): Promise<string> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    /* ignore body read failures */
  }
  if (res.status === 401 || res.status === 403) return 'Invalid or unauthorized API key.';
  if (res.status === 429) return 'Rate limited or out of quota — try again later.';
  if (res.status >= 500) return `Provider server error (${res.status}).`;
  return `Request failed (${res.status})${detail ? `: ${detail}` : ''}`;
}
