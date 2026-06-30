// Typed messaging protocol between contexts:
//   content script  --(Port)-->  service worker  --(runtime msg)-->  offscreen
// Plus a one-shot `get-availability` runtime request used by the popup/card.

import type { Availability, ConcreteProviderId, Settings, SummarizeOptions } from './types';
import type { SummaryInput, SummaryResult } from './types';
import type { ProviderProgress } from '@/providers/types';

export const SUMMARIZE_PORT = 'rmp-summarize';

// --- content <-> service worker (Port) ------------------------------------

export interface SummarizeRequest {
  type: 'summarize';
  legacyId: number;
  input: SummaryInput;
  settings: Settings;
  /** Bypass the cache and regenerate. */
  force?: boolean;
}

export type SummarizeEvent =
  | { type: 'progress'; providerId: ConcreteProviderId; progress: ProviderProgress }
  | { type: 'chunk'; text: string }
  | { type: 'result'; providerId: ConcreteProviderId; cached: boolean; result: SummaryResult }
  | {
      type: 'error';
      message: string;
      providerId?: ConcreteProviderId | null;
      availability?: Availability;
    };

// --- service worker <-> offscreen (runtime messages) ----------------------

export type OffscreenInbound =
  | { type: 'offscreen:availability'; requestId: string }
  | {
      type: 'offscreen:summarize';
      requestId: string;
      input: SummaryInput;
      options: SummarizeOptions;
    };

export type OffscreenOutbound =
  | { type: 'offscreen:progress'; requestId: string; progress: ProviderProgress }
  | { type: 'offscreen:result'; requestId: string; result: SummaryResult }
  | { type: 'offscreen:error'; requestId: string; message: string };

// --- popup/card -> service worker (one-shot) ------------------------------

export interface GetAvailabilityRequest {
  type: 'get-availability';
  settings: Settings;
}

export interface OpenOptionsRequest {
  type: 'open-options';
}

export interface AvailabilityReport {
  providerId: ConcreteProviderId | null;
  availability: Availability;
}

// --- content-side helpers -------------------------------------------------

export interface SummaryHandlers {
  onProgress?: (event: Extract<SummarizeEvent, { type: 'progress' }>) => void;
  onChunk?: (text: string) => void;
}

/**
 * Run a summary request over a Port, streaming progress to handlers and
 * resolving with the final result. Used from the content-script card.
 */
export function requestSummary(
  request: Omit<SummarizeRequest, 'type'>,
  handlers: SummaryHandlers = {},
): Promise<{ result: SummaryResult; providerId: ConcreteProviderId; cached: boolean }> {
  return new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({ name: SUMMARIZE_PORT });
    let settled = false;

    port.onMessage.addListener((message) => {
      const event = message as SummarizeEvent;
      switch (event.type) {
        case 'progress':
          handlers.onProgress?.(event);
          break;
        case 'chunk':
          handlers.onChunk?.(event.text);
          break;
        case 'result':
          settled = true;
          resolve({ result: event.result, providerId: event.providerId, cached: event.cached });
          port.disconnect();
          break;
        case 'error':
          settled = true;
          reject(new Error(event.message));
          port.disconnect();
          break;
      }
    });

    port.onDisconnect.addListener(() => {
      if (!settled) reject(new Error('Summary request disconnected.'));
    });

    port.postMessage({ type: 'summarize', ...request } satisfies SummarizeRequest);
  });
}

export async function getAvailability(settings: Settings): Promise<AvailabilityReport> {
  const response = (await chrome.runtime.sendMessage({
    type: 'get-availability',
    settings,
  } satisfies GetAvailabilityRequest)) as AvailabilityReport | undefined;
  return response ?? { providerId: null, availability: 'unavailable' };
}

/** Ask the background worker to open the options page (content scripts can't). */
export function openOptionsPage(): void {
  void chrome.runtime.sendMessage({ type: 'open-options' } satisfies OpenOptionsRequest);
}
