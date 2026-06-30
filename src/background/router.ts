// Service-worker message router. Owns provider selection and (in later phases)
// the summary cache. On-device requests are delegated to the offscreen document;
// cloud requests are handled here (Phase 5).

import type { ConcreteProviderId, Settings, SummarizeOptions } from '@/lib/types';
import {
  SUMMARIZE_PORT,
  type AvailabilityReport,
  type GetAvailabilityRequest,
  type SummarizeEvent,
  type SummarizeRequest,
} from '@/lib/messaging';
import { providerHasKey, resolveProviderId } from '@/providers/select';
import { getCloudProvider } from '@/providers/registry';
import { buildCacheKey, getCachedSummary, setCachedSummary } from './cache';
import { getChromeAvailability, summarizeOnDevice } from './offscreen-controller';

function optionsFor(providerId: ConcreteProviderId, settings: Settings): SummarizeOptions {
  return {
    length: settings.length,
    tone: settings.tone,
    model: providerId === 'chrome' ? undefined : settings.models[providerId],
  };
}

async function handleSummarize(port: chrome.runtime.Port, req: SummarizeRequest): Promise<void> {
  const post = (event: SummarizeEvent) => port.postMessage(event);
  try {
    const chromeAvailability = await getChromeAvailability();
    const providerId = resolveProviderId(req.settings, {
      chromeAvailable: chromeAvailability === 'available',
    });

    if (!providerId) {
      post({
        type: 'error',
        message:
          'No AI provider is available. Enable Chrome built-in AI or add an API key in settings.',
        providerId: null,
      });
      return;
    }

    const options = optionsFor(providerId, req.settings);

    const cacheKey = buildCacheKey({
      legacyId: req.legacyId,
      reviewCount: req.input.stats.count,
      providerId,
      model: options.model,
      length: req.settings.length,
      tone: req.settings.tone,
      maxReviews: req.settings.maxReviews,
      recencyWeighting: req.settings.recencyWeighting,
      courseFilter: req.input.courseFilter ?? null,
    });

    if (!req.force) {
      const cached = await getCachedSummary(cacheKey, req.settings.cacheTtlHours);
      if (cached) {
        post({ type: 'result', providerId, cached: true, result: cached.result });
        return;
      }
    }

    if (providerId === 'chrome') {
      if (chromeAvailability === 'unavailable' || chromeAvailability === 'needs-key') {
        post({
          type: 'error',
          message: 'On-device AI is unavailable on this device.',
          providerId,
          availability: chromeAvailability,
        });
        return;
      }
      const result = await summarizeOnDevice(req.input, options, (progress) =>
        post({ type: 'progress', providerId, progress }),
      );
      await setCachedSummary(cacheKey, providerId, result);
      post({ type: 'result', providerId, cached: false, result });
      return;
    }

    // Cloud providers (anthropic | openai | gemini), called from the worker.
    if (!providerHasKey(req.settings, providerId)) {
      post({
        type: 'error',
        message: `Add your ${providerId} API key in settings to use it.`,
        providerId,
        availability: 'needs-key',
      });
      return;
    }
    const result = await getCloudProvider(providerId).summarize(
      { input: req.input, options, apiKey: req.settings.apiKeys[providerId] },
      { onProgress: (progress) => post({ type: 'progress', providerId, progress }) },
    );
    await setCachedSummary(cacheKey, providerId, result);
    post({ type: 'result', providerId, cached: false, result });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
}

async function handleAvailability(req: GetAvailabilityRequest): Promise<AvailabilityReport> {
  const chromeAvailability = await getChromeAvailability();
  const providerId = resolveProviderId(req.settings, {
    chromeAvailable: chromeAvailability === 'available',
  });
  if (!providerId) return { providerId: null, availability: 'unavailable' };
  if (providerId === 'chrome') return { providerId, availability: chromeAvailability };
  return {
    providerId,
    availability: providerHasKey(req.settings, providerId) ? 'available' : 'needs-key',
  };
}

export function initRouter(): void {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== SUMMARIZE_PORT) return;
    port.onMessage.addListener((message) => {
      const msg = message as SummarizeRequest;
      if (msg?.type === 'summarize') void handleSummarize(port, msg);
    });
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const msg = message as { type?: string };
    if (msg?.type === 'get-availability') {
      handleAvailability(message as GetAvailabilityRequest).then(sendResponse, () =>
        sendResponse({ providerId: null, availability: 'unavailable' }),
      );
      return true; // async sendResponse
    }
    if (msg?.type === 'open-options') {
      void chrome.runtime.openOptionsPage();
      return undefined;
    }
    return undefined;
  });
}
