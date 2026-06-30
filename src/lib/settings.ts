import browser from 'webextension-polyfill';
import type { Settings } from './types';
import { ALL_SECTIONS, DEFAULT_SETTINGS, mergeSettings } from './settings-defaults';

export { ALL_SECTIONS, DEFAULT_SETTINGS, mergeSettings };

const STORAGE_KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(STORAGE_KEY);
  return mergeSettings(stored[STORAGE_KEY] as Partial<Settings> | undefined);
}

/** Deep-merge a patch into the stored settings and persist the result. */
export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await loadSettings();
  const next = mergeSettings({ ...current, ...patch });
  await browser.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

export function onSettingsChanged(callback: (settings: Settings) => void): () => void {
  const listener = (changes: Record<string, browser.Storage.StorageChange>, areaName: string) => {
    if (areaName === 'local' && changes[STORAGE_KEY]) {
      callback(mergeSettings(changes[STORAGE_KEY].newValue as Partial<Settings> | undefined));
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
