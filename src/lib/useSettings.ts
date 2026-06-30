import { useCallback, useEffect, useState } from 'react';
import type { SectionKey, Settings } from './types';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings';

type CloudId = keyof Settings['apiKeys'];

export interface UseSettings {
  settings: Settings;
  loaded: boolean;
  /** Patch top-level fields (deep-merges the known nested objects). */
  update: (patch: Partial<Settings>) => void;
  setApiKey: (id: CloudId, value: string) => void;
  setModel: (id: CloudId, value: string) => void;
  setSection: (key: SectionKey, value: boolean) => void;
}

/** React hook: load settings, expose them, and persist changes. */
export function useSettings(): UseSettings {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadSettings().then((s) => {
      if (!cancelled) {
        setSettings(s);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = useCallback((next: Settings) => {
    void saveSettings(next);
    return next;
  }, []);

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) =>
        commit({
          ...prev,
          ...patch,
          models: { ...prev.models, ...patch.models },
          apiKeys: { ...prev.apiKeys, ...patch.apiKeys },
          sections: { ...prev.sections, ...patch.sections },
        }),
      );
    },
    [commit],
  );

  const setApiKey = useCallback(
    (id: CloudId, value: string) => {
      setSettings((prev) => commit({ ...prev, apiKeys: { ...prev.apiKeys, [id]: value } }));
    },
    [commit],
  );

  const setModel = useCallback(
    (id: CloudId, value: string) => {
      setSettings((prev) => commit({ ...prev, models: { ...prev.models, [id]: value } }));
    },
    [commit],
  );

  const setSection = useCallback(
    (key: SectionKey, value: boolean) => {
      setSettings((prev) => commit({ ...prev, sections: { ...prev.sections, [key]: value } }));
    },
    [commit],
  );

  return { settings, loaded, update, setApiKey, setModel, setSection };
}
