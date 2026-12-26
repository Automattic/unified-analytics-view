import { defineConfig } from 'vitest/config';

/* The suite that has browsers: what a view does in a page, which no test in `test/` can see, since nothing there lays
 * anything out. Each browser is a project, so a machine that has one of them runs that one:
 *
 *   pnpm browsers                       in Chromium, Firefox and WebKit
 *   pnpm browsers --project chromium    in one of them
 *
 * They are the ones Playwright brings (`pnpm --filter @unified-analytics/bench exec playwright install`), and CI has
 * all three (.github/workflows/browsers.yml). A test that fails leaves a picture of its page in captures/failed/. */
export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../node_modules/.vite',
  test: {
    globalSetup: './setup.ts',
    testTimeout: 300_000,
    // Several pages are at work in one browser, so on a slow machine one can take seconds to say how it stands.
    expect: { poll: { timeout: 30_000 } },
    // A test spends its time in a page of its own, so those of a file run side by side.
    sequence: { concurrent: true }, maxConcurrency: 4,
    projects: (['chromium', 'firefox', 'webkit'] as const).map((browser) => ({ extends: true as const, test: { name: browser, provide: { browser } } })),
  },
});
