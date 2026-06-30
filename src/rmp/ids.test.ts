import { describe, it, expect } from 'vitest';
import { legacyIdToNodeId, nodeIdToLegacyId, extractLegacyIdFromUrl, isProfessorUrl } from './ids';

describe('legacyId <-> nodeId', () => {
  it('encodes a legacy id to the relay node id', () => {
    // base64("Teacher-12345")
    expect(legacyIdToNodeId(12345)).toBe('VGVhY2hlci0xMjM0NQ==');
  });

  it('round-trips numeric and string ids', () => {
    expect(nodeIdToLegacyId(legacyIdToNodeId(98765))).toBe(98765);
    expect(nodeIdToLegacyId(legacyIdToNodeId('42'))).toBe(42);
  });

  it('returns null for malformed node ids', () => {
    expect(nodeIdToLegacyId('not-base64!!')).toBeNull();
    expect(nodeIdToLegacyId(btoa('School-999'))).toBeNull();
  });
});

describe('extractLegacyIdFromUrl', () => {
  it('parses the modern /professor/<id> path', () => {
    expect(extractLegacyIdFromUrl('https://www.ratemyprofessors.com/professor/123456')).toBe(
      123456,
    );
  });

  it('parses with query string and trailing segments', () => {
    expect(
      extractLegacyIdFromUrl('https://www.ratemyprofessors.com/professor/123456?foo=bar'),
    ).toBe(123456);
  });

  it('parses the legacy ShowRatings.jsp?tid= form', () => {
    expect(
      extractLegacyIdFromUrl('https://www.ratemyprofessors.com/ShowRatings.jsp?tid=7788'),
    ).toBe(7788);
  });

  it('returns null for non-professor pages', () => {
    expect(extractLegacyIdFromUrl('https://www.ratemyprofessors.com/search/professors')).toBeNull();
    expect(extractLegacyIdFromUrl('https://example.com/professor/1')).not.toBeNull(); // host-agnostic
    expect(extractLegacyIdFromUrl('garbage')).toBeNull();
  });
});

describe('isProfessorUrl', () => {
  it('is true only when a legacy id is present', () => {
    expect(isProfessorUrl('https://www.ratemyprofessors.com/professor/1')).toBe(true);
    expect(isProfessorUrl('https://www.ratemyprofessors.com/')).toBe(false);
  });
});
