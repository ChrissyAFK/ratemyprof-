import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeStats, fetchProfessorData } from '@/rmp';
import { prioritizeReviews } from '@/prompt/reduce';
import { loadSettings } from '@/lib/settings';
import { openOptionsPage, requestSummary } from '@/lib/messaging';
import type {
  ConcreteProviderId,
  ProfessorData,
  ReviewStats,
  Settings,
  SummaryResult,
} from '@/lib/types';
import type { ProviderProgress } from '@/providers/types';

type Phase = 'idle' | 'loading' | 'summarizing' | 'done' | 'empty' | 'error';

const PROVIDER_LABEL: Record<ConcreteProviderId, string> = {
  chrome: 'On-device',
  anthropic: 'Claude',
  openai: 'OpenAI',
  gemini: 'Gemini',
};

function confidenceLabel(count: number): string {
  if (count >= 20) return 'High confidence';
  if (count >= 8) return 'Medium confidence';
  return 'Low confidence';
}

function progressText(p: ProviderProgress): string {
  switch (p.stage) {
    case 'checking':
      return 'Checking the on-device model…';
    case 'downloading':
      return `Downloading model… ${Math.round((p.pct ?? 0) * 100)}%`;
    case 'summarizing':
      return p.detail ? `Reading reviews… (${p.detail})` : 'Reading the reviews…';
    case 'reducing':
      return 'Writing the summary…';
  }
}

function progressFraction(p: ProviderProgress | null): number | null {
  if (!p) return null;
  if (p.stage === 'downloading') return p.pct ?? null;
  if (p.stage === 'summarizing' && typeof p.pct === 'number') return p.pct;
  return null;
}

export function Card({ legacyId }: { legacyId: number }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [data, setData] = useState<ProfessorData | null>(null);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [providerId, setProviderId] = useState<ConcreteProviderId | null>(null);
  const [cached, setCached] = useState(false);
  const [progress, setProgress] = useState<ProviderProgress | null>(null);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [sections, setSections] = useState<Settings['sections'] | null>(null);
  const [course, setCourse] = useState<string | null>(null);

  // Hold fetched reviews in a ref so re-summarizing (e.g. a course change) reuses
  // them without re-fetching and without churning the `run` callback identity.
  const dataRef = useRef<ProfessorData | null>(null);

  const run = useCallback(
    async (force: boolean, courseFilter: string | null) => {
      setError('');
      setProgress(null);
      try {
        const settings = await loadSettings();
        setSections(settings.sections);

        let pdata = dataRef.current;
        if (!pdata || force) {
          setPhase('loading');
          pdata = await fetchProfessorData(legacyId, { maxReviews: settings.maxReviews });
          dataRef.current = pdata;
          setData(pdata);
        }

        const filtered = courseFilter
          ? pdata.reviews.filter((r) => r.className === courseFilter)
          : pdata.reviews;
        const computed = computeStats(filtered);
        setStats(computed);
        if (!filtered.length) {
          setPhase('empty');
          return;
        }

        const reviews = prioritizeReviews(filtered, {
          max: settings.maxReviews,
          recencyWeighting: settings.recencyWeighting,
        });
        setPhase('summarizing');
        const response = await requestSummary(
          {
            legacyId,
            input: {
              professor: {
                firstName: pdata.meta.firstName,
                lastName: pdata.meta.lastName,
                department: pdata.meta.department,
              },
              stats: computed,
              reviews,
              courseFilter,
            },
            settings,
            force,
          },
          { onProgress: (event) => setProgress(event.progress) },
        );
        setResult(response.result);
        setProviderId(response.providerId);
        setCached(response.cached);
        setPhase('done');
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setPhase('error');
      }
    },
    [legacyId],
  );

  useEffect(() => {
    let cancelled = false;
    void loadSettings().then((settings) => {
      if (cancelled) return;
      setSections(settings.sections);
      if (settings.autoRun) void run(false, null);
      else setPhase('idle');
    });
    return () => {
      cancelled = true;
    };
  }, [run]);

  const courses = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.reviews.map((r) => r.className).filter((c): c is string => Boolean(c)))]
      .sort()
      .slice(0, 40);
  }, [data]);

  const show = (key: keyof Settings['sections']) => !sections || sections[key];
  const onCourseChange = (value: string) => {
    const next = value || null;
    setCourse(next);
    void run(false, next);
  };

  return (
    <div className="rmp-card">
      <div className="rmp-header">
        <span className="rmp-logo">
          RateMyProf<span>+</span>
        </span>
        {providerId && phase === 'done' && (
          <span className="rmp-badge">{PROVIDER_LABEL[providerId]}</span>
        )}
        {stats && phase === 'done' && (
          <span className="rmp-badge">{confidenceLabel(stats.count)}</span>
        )}
        {cached && phase === 'done' && <span className="rmp-badge">cached</span>}
        <span className="rmp-spacer" />
        <button
          type="button"
          className="rmp-iconbtn"
          title={collapsed ? 'Expand' : 'Collapse'}
          aria-label={collapsed ? 'Expand summary' : 'Collapse summary'}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? '▸' : '▾'}
        </button>
      </div>

      {!collapsed && (
        <div className="rmp-body">
          {stats && stats.count > 0 && (
            <div className="rmp-statgrid">
              {stats.avgQuality !== null && (
                <span className="rmp-stat">
                  Quality <b>{stats.avgQuality}</b>/5
                </span>
              )}
              {stats.avgDifficulty !== null && (
                <span className="rmp-stat">
                  Difficulty <b>{stats.avgDifficulty}</b>/5
                </span>
              )}
              {stats.wouldTakeAgainPercent !== null && (
                <span className="rmp-stat">
                  Would retake <b>{stats.wouldTakeAgainPercent}%</b>
                </span>
              )}
              <span className="rmp-stat">
                <b>{stats.count}</b> reviews
              </span>
            </div>
          )}

          {courses.length > 1 && (phase === 'done' || phase === 'empty') && (
            <div className="rmp-controls">
              <label className="rmp-foot" htmlFor="rmp-course">
                Course
              </label>
              <select
                id="rmp-course"
                className="rmp-select"
                value={course ?? ''}
                onChange={(e) => onCourseChange(e.target.value)}
              >
                <option value="">All courses</option>
                {courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {phase === 'idle' && (
            <button type="button" className="rmp-button" onClick={() => void run(false, course)}>
              ✨ Summarize reviews
            </button>
          )}

          {(phase === 'loading' || phase === 'summarizing') && (
            <>
              <div className="rmp-loading">
                <span className="rmp-spinner" />
                <span>
                  {phase === 'loading'
                    ? 'Loading reviews…'
                    : progress
                      ? progressText(progress)
                      : 'Summarizing…'}
                </span>
              </div>
              {progressFraction(progress) !== null && (
                <div className="rmp-progress">
                  <div
                    className="rmp-progress-bar"
                    style={{ width: `${Math.round((progressFraction(progress) ?? 0) * 100)}%` }}
                  />
                </div>
              )}
              <div className="rmp-skeleton w70" />
              <div className="rmp-skeleton" />
              <div className="rmp-skeleton w40" />
            </>
          )}

          {phase === 'empty' && (
            <p className="rmp-foot">No reviews found{course ? ` for ${course}` : ''} yet.</p>
          )}

          {phase === 'error' && (
            <>
              <p className="rmp-error">{error}</p>
              <div className="rmp-actions">
                <button type="button" className="rmp-button" onClick={() => void run(true, course)}>
                  Try again
                </button>
                <button type="button" className="rmp-link" onClick={() => openOptionsPage()}>
                  Open settings
                </button>
              </div>
            </>
          )}

          {phase === 'done' && result && (
            <>
              {show('tldr') && result.tldr && <p className="rmp-tldr">{result.tldr}</p>}

              {(show('pros') || show('cons')) &&
                (result.pros.length > 0 || result.cons.length > 0) && (
                  <div className="rmp-cols">
                    {show('pros') && result.pros.length > 0 && (
                      <div className="rmp-section">
                        <p className="rmp-section-title">Strengths</p>
                        <ul className="rmp-list rmp-pro">
                          {result.pros.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {show('cons') && result.cons.length > 0 && (
                      <div className="rmp-section">
                        <p className="rmp-section-title">Watch-outs</p>
                        <ul className="rmp-list rmp-con">
                          {result.cons.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

              {show('teachingStyle') && result.teachingStyle && (
                <div className="rmp-section">
                  <p className="rmp-section-title">Teaching style</p>
                  <p className="rmp-text">{result.teachingStyle}</p>
                </div>
              )}

              {show('difficulty') && result.difficulty && (
                <div className="rmp-section">
                  <p className="rmp-section-title">Difficulty &amp; workload</p>
                  <p className="rmp-text">{result.difficulty}</p>
                </div>
              )}

              {show('tips') && result.tips.length > 0 && (
                <div className="rmp-section">
                  <p className="rmp-section-title">Tips to succeed</p>
                  <ul className="rmp-list">
                    {result.tips.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {show('bestFor') && result.bestFor && (
                <div className="rmp-section">
                  <p className="rmp-section-title">Best for</p>
                  <p className="rmp-text">{result.bestFor}</p>
                </div>
              )}

              {show('tags') && result.highlightTags.length > 0 && (
                <div className="rmp-section">
                  <p className="rmp-section-title">Common tags</p>
                  <div className="rmp-tags">
                    {result.highlightTags.map((t, i) => (
                      <span key={i} className="rmp-tag">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rmp-actions">
                {show('sentiment') && (
                  <span className="rmp-sentiment">
                    <span className={`rmp-dot ${result.sentiment}`} />
                    {result.sentiment === 'positive'
                      ? 'Mostly positive'
                      : result.sentiment === 'negative'
                        ? 'Mostly negative'
                        : 'Mixed reviews'}
                  </span>
                )}
                <button type="button" className="rmp-link" onClick={() => void run(true, course)}>
                  Re-summarize
                </button>
                <span className="rmp-foot right">AI summary — verify against reviews.</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
