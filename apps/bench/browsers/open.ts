import { mkdirSync } from 'node:fs';
import { chromium, firefox, webkit, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { expect, inject, test } from 'vitest';

/** A page, and what it has said so far: every error nobody caught, and what it wrote in its console as an error or a warning. */
export interface Opened { page: Page; said: string[] }

const pictures = new URL('../captures/failed/', import.meta.url).pathname;
/** What Firefox says of itself and of no view: that a policy refused the icon it asks every site for, that a page's
 * script read a size before the page had loaded, which a view does as soon as it has its data, and that a site left with
 * nobody's click in it, as the bench is here, may be there to track its reader. */
const FIREFOX = /favicon\.ico|Layout was forced before the page was fully loaded|a bounce tracker/;

/** A test with a browser. `open` is handed an address, of the bench or of the host, and a page is held to say nothing: a
 * test that means one to takes what was said out of `said`. */
export const it = test
  .extend('browser', { scope: 'file' }, async ({}, { onCleanup }): Promise<Browser> => {
    const browser = await { chromium, firefox, webkit }[inject('browser')].launch();
    onCleanup(() => browser.close());
    return browser;
  })
  .extend('open', async ({ browser, task }, { onCleanup }) => {
    const all: Opened[] = [];
    onCleanup(async () => {
      if (task.result?.state === 'fail') {
        mkdirSync(pictures, { recursive: true });
        for (const [i, { page }] of all.entries()) await page.screenshot({ path: `${pictures}${inject('browser')} ${task.name.replace(/\W+/g, ' ').slice(0, 80)} ${i + 1}.png` }).catch(() => {});
      }
      await Promise.all(all.map(({ page }) => page.context().close()));
      for (const { said } of all) expect(said).toEqual([]);
    });
    return async (url: string, options: BrowserContextOptions = {}): Promise<Opened> => {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options })).newPage(), said: string[] = [];
      page.on('pageerror', (e) => said.push(e.message));
      page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !FIREFOX.test(m.text())) said.push(m.text()); });
      // A "ResizeObserver loop" error is told to the page's window alone, with nothing thrown: it is said in the console here.
      await page.addInitScript(() => addEventListener('error', (e) => { if (!e.error) console.error(e.message); }));
      all.push({ page, said });
      await page.goto(url);
      return { page, said };
    };
  });
