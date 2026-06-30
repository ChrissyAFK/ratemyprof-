// Mounts the summary card into a Shadow DOM host on the page. Loaded lazily by
// the content script only on professor pages, so React isn't bundled into the
// always-on content script.

import { createRoot, type Root } from 'react-dom/client';
import { Card } from './Card';
import cardCss from './card.css?inline';

const HOST_ID = 'ratemyprof-plus-card';

let root: Root | null = null;
let hostEl: HTMLElement | null = null;

function createHost(): void {
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.display = 'block';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = cardCss;
  shadow.appendChild(style);

  const mountPoint = document.createElement('div');
  shadow.appendChild(mountPoint);

  const anchor = document.querySelector('main') ?? document.body;
  anchor.insertBefore(host, anchor.firstChild);

  hostEl = host;
  root = createRoot(mountPoint);
}

function cleanup(): void {
  root?.unmount();
  root = null;
  hostEl?.remove();
  hostEl = null;
}

export function mountCard(legacyId: number): void {
  if (!hostEl || !document.contains(hostEl)) {
    cleanup();
    createHost();
  }
  root?.render(<Card key={legacyId} legacyId={legacyId} />);
}

export function unmountCard(): void {
  cleanup();
}
