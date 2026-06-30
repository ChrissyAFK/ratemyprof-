import type {
  Availability,
  ConcreteProviderId,
  SummarizeOptions,
  SummaryInput,
  SummaryResult,
} from '@/lib/types';

export interface ProviderProgress {
  stage: 'checking' | 'downloading' | 'summarizing' | 'reducing';
  /** 0–1 download/work fraction when known. */
  pct?: number;
  detail?: string;
}

export interface ProviderCallbacks {
  onProgress?: (progress: ProviderProgress) => void;
  /** Incremental text, when the provider streams. */
  onChunk?: (text: string) => void;
}

export interface SummarizePayload {
  input: SummaryInput;
  options: SummarizeOptions;
  /** Secret for cloud providers; never persisted with the result. */
  apiKey?: string;
}

export class ProviderUnavailableError extends Error {
  constructor(
    readonly providerId: ConcreteProviderId,
    readonly availability: Availability,
    message?: string,
  ) {
    super(message ?? `Provider "${providerId}" is unavailable (${availability}).`);
    this.name = 'ProviderUnavailableError';
  }
}

export interface SummarizerProvider {
  readonly id: ConcreteProviderId;
  availability(ctx: { apiKey?: string }): Promise<Availability>;
  summarize(
    payload: SummarizePayload,
    callbacks?: ProviderCallbacks,
    signal?: AbortSignal,
  ): Promise<SummaryResult>;
}
