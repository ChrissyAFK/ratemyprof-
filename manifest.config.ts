import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json';

const isFirefox = process.env.BROWSER === 'firefox';

export default defineManifest({
  manifest_version: 3,
  name: 'RateMyProf+ — AI Review Summaries',
  version: pkg.version,
  description: 'Adds AI-generated summaries of professor reviews to RateMyProfessors.',
  icons: {
    16: 'icons/icon-16.png',
    32: 'icons/icon-32.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'RateMyProf+',
    default_icon: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
  },
  options_page: 'src/options/index.html',
  // Firefox MV3 uses a background script array; Chromium uses a module service worker.
  background: isFirefox
    ? ({ scripts: ['src/background/index.ts'], type: 'module' } as never)
    : { service_worker: 'src/background/index.ts', type: 'module' },
  content_scripts: [
    {
      matches: ['*://*.ratemyprofessors.com/*'],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
    },
  ],
  // 'offscreen' is Chromium-only (the on-device path runs there); Firefox omits
  // it and uses the cloud providers instead.
  permissions: isFirefox ? ['storage', 'activeTab'] : ['storage', 'offscreen', 'activeTab'],
  host_permissions: [
    'https://www.ratemyprofessors.com/*',
    'https://api.anthropic.com/*',
    'https://api.openai.com/*',
    'https://generativelanguage.googleapis.com/*',
  ],
  ...(isFirefox
    ? {
        browser_specific_settings: {
          gecko: {
            id: 'ratemyprof-plus@example.com',
            // data_collection_permissions requires Firefox 140+.
            strict_min_version: '140.0',
            // The add-on itself collects/transmits no user data to the developer.
            // (On-device is the default; cloud calls go to the user's own provider.)
            data_collection_permissions: { required: ['none'] },
          },
        },
      }
    : { minimum_chrome_version: '116' }),
});
