import { describe, it, expect, vi, afterEach } from 'vitest';
import { anthropicProvider } from './anthropic';
import { openaiProvider } from './openai';
import { geminiProvider } from './gemini';
import { ProviderUnavailableError } from './types';
import type { SummarizePayload } from './types';
import type { SummaryInput } from '@/lib/types';

const input: SummaryInput = {
  professor: { firstName: 'Ada', lastName: 'Lovelace', department: 'CS' },
  stats: {
    count: 2,
    avgQuality: 4,
    avgDifficulty: 3,
    wouldTakeAgainPercent: 80,
    topTags: [],
    gradeDistribution: [],
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
    onlineCount: 0,
    newestDate: null,
    oldestDate: null,
    recentTrend: 'insufficient',
  },
  reviews: [],
};

const payload = (apiKey?: string): SummarizePayload => ({
  input,
  options: { length: 'medium', tone: 'neutral' },
  apiKey,
});

function stubFetchJson(body: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('cloud providers', () => {
  it('OpenAI parses JSON-mode content', async () => {
    stubFetchJson({
      choices: [
        {
          message: {
            content: JSON.stringify({ tldr: 'Great', sentiment: 'positive', pros: ['clear'] }),
          },
        },
      ],
    });
    const r = await openaiProvider.summarize(payload('sk-x'));
    expect(r.tldr).toBe('Great');
    expect(r.sentiment).toBe('positive');
    expect(r.pros).toEqual(['clear']);
  });

  it('Anthropic reads the tool_use input', async () => {
    stubFetchJson({
      content: [
        { type: 'text', text: 'ignored' },
        { type: 'tool_use', input: { tldr: 'Solid', sentiment: 'mixed' } },
      ],
    });
    const r = await anthropicProvider.summarize(payload('sk-ant'));
    expect(r.tldr).toBe('Solid');
    expect(r.sentiment).toBe('mixed');
  });

  it('Gemini parses candidate text', async () => {
    stubFetchJson({
      candidates: [
        { content: { parts: [{ text: JSON.stringify({ tldr: 'Ok', sentiment: 'negative' }) }] } },
      ],
    });
    const r = await geminiProvider.summarize(payload('AIza'));
    expect(r.sentiment).toBe('negative');
  });

  it('throws ProviderUnavailableError when no key is set', async () => {
    await expect(openaiProvider.summarize(payload())).rejects.toBeInstanceOf(
      ProviderUnavailableError,
    );
  });

  it('surfaces a friendly message for HTTP 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('nope', { status: 401 }))),
    );
    await expect(openaiProvider.summarize(payload('bad'))).rejects.toThrow(/unauthorized/i);
  });
});
