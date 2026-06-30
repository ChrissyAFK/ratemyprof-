// Content script entry. Runs on every ratemyprofessors.com page, detects
// professor profiles (including SPA navigation), and lazily mounts the summary
// card. Kept tiny on purpose — React + the card load only when needed.

import { extractLegacyIdFromUrl } from '@/rmp/ids';
import { observeUrlChanges } from '@/lib/spa-nav';

let currentId: number | null = null;

async function sync(): Promise<void> {
  const legacyId = extractLegacyIdFromUrl(location.href);
  if (legacyId === currentId) return;

  const previous = currentId;
  currentId = legacyId;

  if (legacyId === null) {
    if (previous !== null) {
      const { unmountCard } = await import('./mount');
      unmountCard();
    }
    return;
  }

  const { mountCard } = await import('./mount');
  mountCard(legacyId);
}

void sync();
observeUrlChanges(() => {
  void sync();
});
