// Offscreen document — the DOM context where on-device Chrome AI actually runs
// (the built-in AI globals are unavailable in the MV3 service worker). It
// receives requests from the background worker and streams progress/results
// back via runtime messages.

import { chromeProvider } from '@/providers/chrome';
import type { OffscreenInbound } from '@/lib/messaging';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const msg = message as OffscreenInbound;
  if (!msg || typeof msg !== 'object') return undefined;

  if (msg.type === 'offscreen:availability') {
    chromeProvider.availability({}).then(
      (availability) => sendResponse(availability),
      () => sendResponse('unavailable'),
    );
    return true; // respond asynchronously
  }

  if (msg.type === 'offscreen:summarize') {
    const { requestId, input, options } = msg;
    chromeProvider
      .summarize(
        { input, options },
        {
          onProgress: (progress) => {
            void chrome.runtime
              .sendMessage({ type: 'offscreen:progress', requestId, progress })
              .catch(() => {});
          },
        },
      )
      .then(
        (result) => chrome.runtime.sendMessage({ type: 'offscreen:result', requestId, result }),
        (err) =>
          chrome.runtime.sendMessage({
            type: 'offscreen:error',
            requestId,
            message: err instanceof Error ? err.message : String(err),
          }),
      )
      .catch(() => {});
    return false; // results are delivered via separate messages
  }

  return undefined;
});

console.debug('[RateMyProf+] offscreen ready');
export {};
