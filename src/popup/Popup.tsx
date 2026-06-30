import { useCallback, useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import { useSettings } from '@/lib/useSettings';
import { getAvailability } from '@/lib/messaging';
import { downloadOnDeviceModel } from '@/providers/chrome';
import type { Availability, ConcreteProviderId } from '@/lib/types';

const PROVIDER_LABEL: Record<ConcreteProviderId, string> = {
  chrome: 'On-device (Chrome AI)',
  anthropic: 'Claude',
  openai: 'OpenAI',
  gemini: 'Gemini',
};

export function Popup() {
  const { settings, loaded } = useSettings();
  const [providerId, setProviderId] = useState<ConcreteProviderId | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [pct, setPct] = useState(0);

  const refresh = useCallback(async () => {
    const report = await getAvailability(settings);
    setProviderId(report.providerId);
    setAvailability(report.availability);
  }, [settings]);

  useEffect(() => {
    if (loaded) void refresh();
  }, [loaded, refresh]);

  const onDownload = async () => {
    setDownloading(true);
    setPct(0);
    try {
      await downloadOnDeviceModel((p) => setPct(p));
      await refresh();
    } catch {
      // surfaced via the refreshed availability
    } finally {
      setDownloading(false);
    }
  };

  const canDownload =
    !downloading && (availability === 'downloadable' || availability === 'downloading');

  return (
    <main className="w-80 bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="bg-gradient-to-br from-violet-600 to-indigo-600 px-4 py-3 text-white">
        <h1 className="text-base font-semibold tracking-tight">
          RateMyProf<span className="text-violet-200">+</span>
        </h1>
        <p className="text-xs text-violet-100">AI summaries of professor reviews</p>
      </header>

      <section className="space-y-3 p-4 text-sm">
        <div className="rounded-md bg-slate-100 p-3 dark:bg-slate-900">
          {providerId ? (
            <p>
              Provider: <span className="font-medium">{PROVIDER_LABEL[providerId]}</span>
              {availability && (
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {availability === 'available' && 'Ready to summarize.'}
                  {availability === 'downloadable' && 'Model needs a one-time download.'}
                  {availability === 'downloading' && 'Model is downloading…'}
                  {availability === 'needs-key' && 'Add an API key in settings.'}
                  {availability === 'unavailable' && 'Not available on this device.'}
                </span>
              )}
            </p>
          ) : (
            <p className="text-slate-600 dark:text-slate-300">
              No provider configured yet. Enable Chrome built-in AI or add an API key in settings.
            </p>
          )}
        </div>

        {providerId === 'chrome' && canDownload && (
          <button
            type="button"
            onClick={() => void onDownload()}
            disabled={downloading}
            className="w-full rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-700 disabled:opacity-60"
          >
            {downloading ? `Downloading… ${Math.round(pct * 100)}%` : 'Download on-device model'}
          </button>
        )}

        <p className="text-slate-600 dark:text-slate-300">
          Open a professor&rsquo;s page on RateMyProfessors — a summary card appears at the top of
          their profile.
        </p>

        <button
          type="button"
          onClick={() => void browser.runtime.openOptionsPage()}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Open settings
        </button>
      </section>

      <footer className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800">
        On-device summaries stay on your machine. Unofficial; not affiliated with RateMyProfessors.
      </footer>
    </main>
  );
}
