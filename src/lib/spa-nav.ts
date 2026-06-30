// Detect client-side navigation in single-page apps. RateMyProfessors changes
// the URL via the History API without a full page load, so we patch
// pushState/replaceState (and listen for popstate) to know when to re-render.

export function observeUrlChanges(callback: () => void): () => void {
  const EVENT = 'rmp:locationchange';
  const fire = () => callback();

  const originalPush = history.pushState.bind(history);
  const originalReplace = history.replaceState.bind(history);

  history.pushState = (...args: Parameters<History['pushState']>) => {
    originalPush(...args);
    window.dispatchEvent(new Event(EVENT));
  };
  history.replaceState = (...args: Parameters<History['replaceState']>) => {
    originalReplace(...args);
    window.dispatchEvent(new Event(EVENT));
  };

  window.addEventListener('popstate', fire);
  window.addEventListener(EVENT, fire);

  return () => {
    history.pushState = originalPush;
    history.replaceState = originalReplace;
    window.removeEventListener('popstate', fire);
    window.removeEventListener(EVENT, fire);
  };
}
