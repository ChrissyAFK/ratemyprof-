// On-device provider using Chrome's built-in AI. Prefers the Prompt API
// (`LanguageModel`) with a JSON `responseConstraint` for structured output, and
// falls back to the Summarizer API for a TL;DR when the Prompt API is absent.
//
// IMPORTANT: this must run in a document context (the offscreen document), not
// the service worker — the built-in AI globals are unavailable in Web Workers.
// The very first model *download* may also require a user gesture; the popup
// offers a "download model" button for that, after which this works headlessly.

import type { Availability, SummaryResult } from '@/lib/types';
import { SUMMARY_SCHEMA, coerceSummaryResult, parseSummaryJson } from '@/prompt/schema';
import {
  SYSTEM_CONTEXT,
  buildChunkPrompt,
  buildReducePrompt,
  buildUserPrompt,
} from '@/prompt/template';
import { chunkByCharBudget, formatReviewsForPrompt } from '@/prompt/reduce';
import type { ProviderCallbacks, SummarizePayload, SummarizerProvider } from './types';
import { ProviderUnavailableError } from './types';

/** Conservative character budgets for the small on-device context window. */
const SINGLE_SHOT_BUDGET = 6000;
const CHUNK_BUDGET = 4000;

function hasLanguageModel(): boolean {
  return typeof LanguageModel !== 'undefined';
}
function hasSummarizer(): boolean {
  return typeof Summarizer !== 'undefined';
}

function progressMonitor(cb?: ProviderCallbacks) {
  return (m: CreateMonitor) => {
    m.addEventListener('downloadprogress', (event) => {
      const pct = (event as ProgressEvent).loaded;
      cb?.onProgress?.({ stage: 'downloading', pct });
    });
  };
}

/** One self-contained Prompt API call (fresh session avoids context bleed). */
async function promptOnce(
  prompt: string,
  opts: { system?: string; json?: boolean; cb?: ProviderCallbacks; signal?: AbortSignal },
): Promise<string> {
  const session = await LanguageModel.create({
    initialPrompts: opts.system ? [{ role: 'system', content: opts.system }] : undefined,
    monitor: progressMonitor(opts.cb),
    signal: opts.signal,
  });
  try {
    return await session.prompt(
      prompt,
      opts.json ? { responseConstraint: SUMMARY_SCHEMA } : undefined,
    );
  } finally {
    session.destroy();
  }
}

async function summarizeWithLanguageModel(
  payload: SummarizePayload,
  cb?: ProviderCallbacks,
  signal?: AbortSignal,
): Promise<SummaryResult> {
  const { input, options } = payload;
  cb?.onProgress?.({ stage: 'checking' });
  if ((await LanguageModel.availability()) === 'unavailable') {
    throw new ProviderUnavailableError('chrome', 'unavailable');
  }

  const reviewsText = formatReviewsForPrompt(input.reviews);

  if (reviewsText.length <= SINGLE_SHOT_BUDGET) {
    cb?.onProgress?.({ stage: 'summarizing' });
    const text = await promptOnce(buildUserPrompt(input, options), {
      system: SYSTEM_CONTEXT,
      json: true,
      cb,
      signal,
    });
    return parseSummaryJson(text);
  }

  // Map-reduce: distill each chunk into notes, then synthesize the summary.
  const chunks = chunkByCharBudget(input.reviews, CHUNK_BUDGET);
  const notes: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    cb?.onProgress?.({
      stage: 'summarizing',
      pct: i / chunks.length,
      detail: `${i + 1}/${chunks.length}`,
    });
    const note = await promptOnce(buildChunkPrompt(formatReviewsForPrompt(chunks[i])), {
      system: SYSTEM_CONTEXT,
      cb,
      signal,
    });
    notes.push(note);
  }

  cb?.onProgress?.({ stage: 'reducing' });
  const text = await promptOnce(buildReducePrompt(notes.join('\n'), input, options), {
    system: SYSTEM_CONTEXT,
    json: true,
    cb,
    signal,
  });
  return parseSummaryJson(text);
}

const LENGTH_MAP = { short: 'short', medium: 'medium', long: 'long' } as const;

async function summarizeWithSummarizer(
  payload: SummarizePayload,
  cb?: ProviderCallbacks,
  signal?: AbortSignal,
): Promise<SummaryResult> {
  const { input, options } = payload;
  cb?.onProgress?.({ stage: 'checking' });
  if ((await Summarizer.availability()) === 'unavailable') {
    throw new ProviderUnavailableError('chrome', 'unavailable');
  }

  const summarizer = await Summarizer.create({
    type: 'key-points',
    format: 'plain-text',
    length: LENGTH_MAP[options.length],
    sharedContext: SYSTEM_CONTEXT,
    monitor: progressMonitor(cb),
    signal,
  });
  try {
    cb?.onProgress?.({ stage: 'summarizing' });
    const text = await summarizer.summarize(buildUserPrompt(input, options), {
      context: 'Summarize these professor reviews for a student.',
    });
    const positive = (input.stats.wouldTakeAgainPercent ?? 50) >= 60;
    const negative = (input.stats.wouldTakeAgainPercent ?? 50) < 40;
    return coerceSummaryResult({
      tldr: text,
      sentiment: positive ? 'positive' : negative ? 'negative' : 'mixed',
      highlightTags: input.stats.topTags.slice(0, 4).map((t) => t.tag),
    });
  } finally {
    summarizer.destroy();
  }
}

/**
 * Trigger the on-device model download from a user-gesture context (the popup).
 * The first download for the Prompt/Summarizer API can require user activation,
 * which the offscreen document lacks — so the popup calls this on a click.
 */
export async function downloadOnDeviceModel(
  onProgress?: (pct: number) => void,
): Promise<Availability> {
  const monitor = (m: CreateMonitor) =>
    m.addEventListener('downloadprogress', (event) =>
      onProgress?.((event as ProgressEvent).loaded),
    );

  if (hasLanguageModel()) {
    const session = await LanguageModel.create({ monitor });
    session.destroy();
    return LanguageModel.availability();
  }
  if (hasSummarizer()) {
    const summarizer = await Summarizer.create({ monitor });
    summarizer.destroy();
    return Summarizer.availability();
  }
  return 'unavailable';
}

export const chromeProvider: SummarizerProvider = {
  id: 'chrome',

  async availability(): Promise<Availability> {
    if (hasLanguageModel()) return LanguageModel.availability();
    if (hasSummarizer()) return Summarizer.availability();
    return 'unavailable';
  },

  summarize(payload, callbacks, signal) {
    if (hasLanguageModel()) return summarizeWithLanguageModel(payload, callbacks, signal);
    if (hasSummarizer()) return summarizeWithSummarizer(payload, callbacks, signal);
    return Promise.reject(new ProviderUnavailableError('chrome', 'unavailable'));
  },
};
