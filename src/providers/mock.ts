// Deterministic provider for tests and for exercising the message pipeline
// without a model. Not used in production code paths.

import type { Availability, ConcreteProviderId, SummaryResult } from '@/lib/types';
import type { ProviderCallbacks, SummarizePayload, SummarizerProvider } from './types';
import { ProviderUnavailableError } from './types';

export interface MockOptions {
  id?: ConcreteProviderId;
  availability?: Availability;
  result?: Partial<SummaryResult>;
}

const BASE_RESULT: SummaryResult = {
  tldr: 'Mock summary.',
  pros: ['Clear'],
  cons: ['Tough'],
  teachingStyle: 'Lecture based.',
  difficulty: 'Moderate.',
  tips: ['Do the reading.'],
  bestFor: 'Motivated students.',
  sentiment: 'mixed',
  highlightTags: ['Tough grader'],
};

export function createMockProvider(opts: MockOptions = {}): SummarizerProvider {
  const id = opts.id ?? 'chrome';
  const availability = opts.availability ?? 'available';
  return {
    id,
    availability: () => Promise.resolve(availability),
    summarize: (_payload: SummarizePayload, cb?: ProviderCallbacks) => {
      if (availability === 'unavailable' || availability === 'needs-key') {
        return Promise.reject(new ProviderUnavailableError(id, availability));
      }
      cb?.onProgress?.({ stage: 'summarizing' });
      return Promise.resolve({ ...BASE_RESULT, ...opts.result });
    },
  };
}
