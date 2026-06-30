# RateMyProf+

A browser extension that injects **AI-generated summaries of professor reviews** into
[RateMyProfessors](https://www.ratemyprofessors.com) professor pages — so you can read one balanced
summary instead of scrolling dozens of reviews.

- **On-device by default.** Uses Chrome's built-in AI (Gemini Nano via the Summarizer / Prompt API)
  so reviews never leave your machine.
- **Bring-your-own-key cloud fallback.** Optionally use **Claude**, **OpenAI**, or **Gemini** with
  your own API key (stored locally, read only by the extension's background worker).
- **Cross-browser.** Chrome, Edge, and Firefox (Manifest V3).

> Unofficial. Not affiliated with or endorsed by RateMyProfessors. Summaries are derived from
> publicly visible reviews and shown only to you.

## Tech stack

TypeScript · Vite · [CRXJS](https://crxjs.dev) · React · Tailwind CSS · Vitest

## Development

```bash
npm install         # install dependencies
npm run dev         # start Vite in watch mode (load dist/ as an unpacked extension)
npm run build       # production build (Chrome/Edge) -> dist/
npm run build:firefox  # Firefox build -> dist-firefox/
npm run build:all   # both targets
npm run package     # build both and zip to artifacts/ (chrome + firefox)
npm run test        # run unit tests (Vitest)
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run lint:ext    # web-ext lint (Firefox build)
```

### Load the unpacked extension (Chrome / Edge)

1. `npm run build`
2. Visit `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → select the `dist/` folder.
4. Open any professor page on RateMyProfessors.

> On-device AI requires Chrome/Edge **138+** on desktop with the built-in model available. The popup
> offers a one-time **Download on-device model** button. Without it (or on Firefox), choose a cloud
> provider and add your API key in settings.

### Load in Firefox

1. `npm run build:firefox`
2. Visit `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick
   `dist-firefox/manifest.json`.
3. Firefox has no built-in AI, so configure a cloud provider (Claude / OpenAI / Gemini) in settings.

See [PRIVACY.md](./PRIVACY.md) for the privacy policy.

## How it works (high level)

```
content script (RMP page) → background service worker → on-device offscreen AI  ┐
        detect + fetch reviews + inject card            ↘ cloud provider (BYOK) ┘
```

The content script detects the professor page, fetches reviews via RateMyProfessors' own GraphQL
endpoint (with a DOM fallback), computes local stats to ground the model, and renders a Shadow-DOM
summary card. Summaries are produced by a pluggable provider layer: on-device first, cloud (your key)
as fallback and as the required path on Firefox.

## License

MIT
