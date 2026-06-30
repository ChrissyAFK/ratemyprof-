import { describe, it, expect } from 'vitest';
import { coerceSummaryResult, parseSummaryJson } from './schema';

describe('coerceSummaryResult', () => {
  it('fills defaults for an empty object', () => {
    const r = coerceSummaryResult({});
    expect(r.tldr).toBe('');
    expect(r.pros).toEqual([]);
    expect(r.sentiment).toBe('mixed');
  });

  it('filters non-string array items and trims', () => {
    const r = coerceSummaryResult({ pros: ['  good ', 2, '', null, 'fair'] });
    expect(r.pros).toEqual(['good', 'fair']);
  });

  it('keeps valid sentiment, coerces invalid to mixed', () => {
    expect(coerceSummaryResult({ sentiment: 'positive' }).sentiment).toBe('positive');
    expect(coerceSummaryResult({ sentiment: 'angry' }).sentiment).toBe('mixed');
  });

  it('caps lists at six items', () => {
    const r = coerceSummaryResult({ tips: Array.from({ length: 10 }, (_, i) => `t${i}`) });
    expect(r.tips).toHaveLength(6);
  });
});

describe('parseSummaryJson', () => {
  it('parses a ```json fenced block', () => {
    const r = parseSummaryJson('```json\n{"tldr":"hi","sentiment":"positive"}\n```');
    expect(r.tldr).toBe('hi');
    expect(r.sentiment).toBe('positive');
  });

  it('extracts an object embedded in prose', () => {
    expect(parseSummaryJson('Sure! {"tldr":"x"} hope that helps').tldr).toBe('x');
  });

  it('falls back to raw text as the TL;DR when not JSON', () => {
    const r = parseSummaryJson('totally not json');
    expect(r.tldr).toBe('totally not json');
    expect(r.sentiment).toBe('mixed');
  });
});
