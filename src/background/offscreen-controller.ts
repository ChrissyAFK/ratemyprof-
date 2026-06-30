// Background-side control of the offscreen document, which hosts the on-device
// AI. Chromium-only: guarded so the background still loads on Firefox (where the
// on-device path is simply reported unavailable).

import type { Availability, SummarizeOptions, SummaryInput, SummaryResult } from '@/lib/types';
import type { OffscreenOutbound } from '@/lib/messaging';
import type { ProviderProgress } from '@/providers/types';

const OFFSCREEN_URL = 'src/offscreen/offscreen.html';
let creating: Promise<void> | null = null;

function offscreenSupported(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.offscreen);
}

async function ensureOffscreen(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: 'Run on-device AI summarization, which is unavailable in the service worker.',
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}

/** Ask the offscreen document whether the on-device model is usable. */
export async function getChromeAvailability(): Promise<Availability> {
  if (__IS_FIREFOX__) return 'unavailable';
  if (!offscreenSupported()) return 'unavailable';
  try {
    await ensureOffscreen();
    const response = await chrome.runtime.sendMessage({
      type: 'offscreen:availability',
      requestId: 'availability',
    });
    return (response as Availability) ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Run an on-device summary in the offscreen document, relaying progress. */
export async function summarizeOnDevice(
  input: SummaryInput,
  options: SummarizeOptions,
  onProgress?: (progress: ProviderProgress) => void,
): Promise<SummaryResult> {
  if (__IS_FIREFOX__ || !offscreenSupported()) {
    throw new Error('On-device AI is not supported in this browser.');
  }
  await ensureOffscreen();
  const requestId = crypto.randomUUID();

  return new Promise<SummaryResult>((resolve, reject) => {
    const listener = (message: unknown) => {
      const msg = message as OffscreenOutbound;
      if (!msg || typeof msg !== 'object' || !('requestId' in msg) || msg.requestId !== requestId) {
        return;
      }
      if (msg.type === 'offscreen:progress') onProgress?.(msg.progress);
      else if (msg.type === 'offscreen:result') {
        cleanup();
        resolve(msg.result);
      } else if (msg.type === 'offscreen:error') {
        cleanup();
        reject(new Error(msg.message));
      }
    };
    const cleanup = () => chrome.runtime.onMessage.removeListener(listener);

    chrome.runtime.onMessage.addListener(listener);
    chrome.runtime
      .sendMessage({ type: 'offscreen:summarize', requestId, input, options })
      .catch((err) => {
        cleanup();
        reject(err instanceof Error ? err : new Error(String(err)));
      });
  });
}
