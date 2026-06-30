// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { parseRelayStore, readRelayStoreFromDocument, scrapeVisibleComments } from './dom-fallback';
import { sampleRelayStore } from '../../test/fixtures/rmp';

describe('parseRelayStore', () => {
  it('collects Rating records and the matching Teacher record', () => {
    const data = parseRelayStore(sampleRelayStore, 123456);
    expect(data).not.toBeNull();
    expect(data!.source).toBe('dom');
    expect(data!.meta.firstName).toBe('Ada');
    expect(data!.reviews).toHaveLength(2);
    expect(data!.reviews[0].comment).toBe('Engaging and fair.');
    expect(data!.reviews[0].tags).toEqual(['Caring', 'Respected']);
  });

  it('returns null when there is no Teacher record', () => {
    expect(parseRelayStore({ a: { __typename: 'Rating' } })).toBeNull();
    expect(parseRelayStore(null)).toBeNull();
  });
});

describe('readRelayStoreFromDocument', () => {
  it('extracts the store from an inline script (with braces inside strings)', () => {
    const store = {
      ...sampleRelayStore,
      UmF0aW5nLTEx: {
        ...(sampleRelayStore['UmF0aW5nLTEx'] as Record<string, unknown>),
        comment: 'Loved the set notation {a, b}; very clear!',
      },
    };
    const script = document.createElement('script');
    script.textContent = `window.__RELAY_STORE__ = ${JSON.stringify(store)};`;
    document.body.appendChild(script);

    const data = readRelayStoreFromDocument(document, 123456);
    expect(data).not.toBeNull();
    expect(data!.reviews[0].comment).toContain('{a, b}');
  });
});

describe('scrapeVisibleComments', () => {
  it('reads comment text from styled-component nodes', () => {
    document.body.innerHTML = `
      <div class="Comments__StyledComments-abc123">This professor is fantastic and fair.</div>
      <div class="Comments__StyledComments-abc123">x</div>
    `;
    const reviews = scrapeVisibleComments(document);
    expect(reviews).toHaveLength(1); // the 1-char node is filtered out
    expect(reviews[0].comment).toContain('fantastic');
  });
});
