// JSON Schema for the structured summary, shared by the on-device Prompt API
// (`responseConstraint`) and the cloud providers (OpenAI `json_schema`, Gemini
// `responseSchema`, Anthropic tool input_schema). Plus a defensive coercer so a
// slightly-off model response never crashes the UI.

import type { SummaryResult } from '@/lib/types';

export const SUMMARY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'tldr',
    'pros',
    'cons',
    'teachingStyle',
    'difficulty',
    'tips',
    'bestFor',
    'sentiment',
    'highlightTags',
  ],
  properties: {
    tldr: {
      type: 'string',
      description: '2-3 sentence overview for a student deciding to enroll.',
    },
    pros: { type: 'array', items: { type: 'string' }, maxItems: 6 },
    cons: { type: 'array', items: { type: 'string' }, maxItems: 6 },
    teachingStyle: { type: 'string', description: 'How they teach and what class is like.' },
    difficulty: { type: 'string', description: 'Difficulty, workload, grading.' },
    tips: { type: 'array', items: { type: 'string' }, maxItems: 6, description: 'How to succeed.' },
    bestFor: { type: 'string', description: 'Which kind of student this professor suits.' },
    sentiment: { type: 'string', enum: ['positive', 'mixed', 'negative'] },
    highlightTags: { type: 'array', items: { type: 'string' }, maxItems: 6 },
  },
} as const;

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asStringArray(value: unknown, max = 6): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
    .slice(0, max);
}

function asSentiment(value: unknown): SummaryResult['sentiment'] {
  return value === 'positive' || value === 'negative' ? value : 'mixed';
}

/** Coerce arbitrary parsed JSON into a valid {@link SummaryResult}. */
export function coerceSummaryResult(input: unknown): SummaryResult {
  const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    tldr: asString(obj.tldr),
    pros: asStringArray(obj.pros),
    cons: asStringArray(obj.cons),
    teachingStyle: asString(obj.teachingStyle),
    difficulty: asString(obj.difficulty),
    tips: asStringArray(obj.tips),
    bestFor: asString(obj.bestFor),
    sentiment: asSentiment(obj.sentiment),
    highlightTags: asStringArray(obj.highlightTags),
  };
}

/** Parse a model's text output into a SummaryResult, tolerating ```json fences. */
export function parseSummaryJson(text: string): SummaryResult {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const raw = (fenced?.[1] ?? text).trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  const slice = start !== -1 && end !== -1 ? raw.slice(start, end + 1) : raw;
  try {
    return coerceSummaryResult(JSON.parse(slice));
  } catch {
    // Last resort: surface the raw text as the TL;DR so the user sees something.
    return coerceSummaryResult({ tldr: text.trim().slice(0, 600), sentiment: 'mixed' });
  }
}
