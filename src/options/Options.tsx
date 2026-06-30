import { useEffect, useState, type ReactNode } from 'react';
import { useSettings } from '@/lib/useSettings';
import { getAvailability } from '@/lib/messaging';
import { clearSummaryCache } from '@/background/cache';
import { ALL_SECTIONS } from '@/lib/settings';
import type { Availability, ProviderId, SectionKey } from '@/lib/types';

const PROVIDERS: Array<{ id: ProviderId; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto', hint: 'On-device if available, else your first cloud key' },
  { id: 'chrome', label: 'On-device (Chrome AI)', hint: 'Private, free, Chrome 138+ desktop' },
  { id: 'anthropic', label: 'Claude', hint: 'Anthropic API key required' },
  { id: 'openai', label: 'OpenAI', hint: 'OpenAI API key required' },
  { id: 'gemini', label: 'Gemini', hint: 'Google AI API key required' },
];

const CLOUD: Array<{ id: 'anthropic' | 'openai' | 'gemini'; label: string; placeholder: string }> =
  [
    { id: 'anthropic', label: 'Claude (Anthropic)', placeholder: 'sk-ant-...' },
    { id: 'openai', label: 'OpenAI', placeholder: 'sk-...' },
    { id: 'gemini', label: 'Gemini (Google AI)', placeholder: 'AIza...' },
  ];

const SECTION_LABELS: Record<SectionKey, string> = {
  tldr: 'TL;DR',
  pros: 'Strengths',
  cons: 'Watch-outs',
  teachingStyle: 'Teaching style',
  difficulty: 'Difficulty & workload',
  tips: 'Tips to succeed',
  bestFor: 'Best for',
  sentiment: 'Overall sentiment',
  tags: 'Common tags',
};

const AVAILABILITY_LABEL: Record<Availability, string> = {
  available: 'Ready',
  downloadable: 'Available to download',
  downloading: 'Downloading…',
  unavailable: 'Unavailable',
  'needs-key': 'Needs an API key',
};

function Card({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-sm font-semibold">{title}</h2>
      {desc && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{desc}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
      />
      {label}
    </label>
  );
}

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-950';

export function Options() {
  const { settings, loaded, update, setApiKey, setModel, setSection } = useSettings();
  const [showKeys, setShowKeys] = useState(false);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [cacheCleared, setCacheCleared] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    void getAvailability(settings).then((report) => {
      if (!cancelled) setAvailability(report.availability);
    });
    return () => {
      cancelled = true;
    };
  }, [loaded, settings]);

  if (!loaded) {
    return <div className="p-10 text-sm text-slate-500">Loading settings…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            RateMyProf<span className="text-violet-600">+</span> settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Changes save automatically.
          </p>
        </header>

        <div className="space-y-4">
          <Card title="AI provider" desc="Where summaries are generated.">
            <select
              value={settings.provider}
              onChange={(e) => update({ provider: e.target.value as ProviderId })}
              className={inputClass}
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.hint}
                </option>
              ))}
            </select>
            {availability && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Status: <span className="font-medium">{AVAILABILITY_LABEL[availability]}</span>
              </p>
            )}
          </Card>

          <Card
            title="API keys"
            desc="Bring your own keys for cloud providers. Stored only in this browser; sent only to the provider you choose."
          >
            <Toggle checked={showKeys} onChange={setShowKeys} label="Show keys" />
            {CLOUD.map((c) => (
              <div key={c.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {c.label} key
                  </label>
                  <input
                    type={showKeys ? 'text' : 'password'}
                    value={settings.apiKeys[c.id]}
                    placeholder={c.placeholder}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => setApiKey(c.id, e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Model</label>
                  <input
                    type="text"
                    value={settings.models[c.id]}
                    onChange={(e) => setModel(c.id, e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            ))}
          </Card>

          <Card title="Summary style">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Length</label>
                <select
                  value={settings.length}
                  onChange={(e) => update({ length: e.target.value as typeof settings.length })}
                  className={inputClass}
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Tone</label>
                <select
                  value={settings.tone}
                  onChange={(e) => update({ tone: e.target.value as typeof settings.tone })}
                  className={inputClass}
                >
                  <option value="neutral">Neutral</option>
                  <option value="casual">Casual</option>
                  <option value="formal">Formal</option>
                </select>
              </div>
            </div>
          </Card>

          <Card title="Sections to show">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ALL_SECTIONS.map((key) => (
                <Toggle
                  key={key}
                  checked={settings.sections[key]}
                  onChange={(v) => setSection(key, v)}
                  label={SECTION_LABELS[key]}
                />
              ))}
            </div>
          </Card>

          <Card title="Reviews & behavior">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Max reviews to analyze: {settings.maxReviews}
              </label>
              <input
                type="range"
                min={10}
                max={150}
                step={10}
                value={settings.maxReviews}
                onChange={(e) => update({ maxReviews: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </div>
            <Toggle
              checked={settings.recencyWeighting}
              onChange={(v) => update({ recencyWeighting: v })}
              label="Prioritize recent reviews"
            />
            <Toggle
              checked={settings.autoRun}
              onChange={(v) => update({ autoRun: v })}
              label="Summarize automatically on professor pages"
            />
          </Card>

          <Card title="Cache" desc="Summaries are cached to avoid re-spending tokens on revisits.">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Keep summaries for: {settings.cacheTtlHours} hours
              </label>
              <input
                type="range"
                min={0}
                max={720}
                step={24}
                value={settings.cacheTtlHours}
                onChange={(e) => update({ cacheTtlHours: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                void clearSummaryCache().then(() => {
                  setCacheCleared(true);
                  setTimeout(() => setCacheCleared(false), 2000);
                });
              }}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {cacheCleared ? 'Cleared ✓' : 'Clear cached summaries'}
            </button>
          </Card>

          <p className="px-1 text-xs text-slate-400">
            RateMyProf+ is unofficial and not affiliated with RateMyProfessors. On-device summaries
            never leave your machine; cloud summaries are sent only to the provider you select.
          </p>
        </div>
      </div>
    </div>
  );
}
