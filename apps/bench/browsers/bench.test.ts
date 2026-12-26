import type { Page } from 'playwright';
import { describe, inject, vi } from 'vitest';
import { PAGES } from '../vite.config.ts';
import { it } from './open.ts';

/** Wait until every view on the page is drawn, those in its frames and those inside another among them. One that is
 * refused never is, and the wait ends in what it says. */
const drawn = (page: Page, any: boolean): Promise<void> => vi.waitFor(async () => {
  const waiting = await page.evaluate((any) => {
    // A view may stand in the shadow root of an element that is none, as a board's do. Inside a view there are only views to look for.
    const views = (root: ParentNode, among: string): Element[] => [...root.querySelectorAll(among)].flatMap((el) => {
      const view = el.localName === 'ua-view', inside = el.shadowRoot ? views(el.shadowRoot, view ? 'ua-view' : '*') : [];
      return view ? [el, ...inside] : inside;
    });
    const pages = [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument!)], all = pages.flatMap((d) => views(d, '*'));
    return [
      ...pages.filter((d) => d.readyState !== 'complete' || d.URL === 'about:blank').map((d) => 'the page ' + d.URL),
      ...(any && !all.length ? ['a view of any kind'] : []),
      ...all.filter((v) => v.getAttribute('state') !== 'drawn').map((v) => v.shadowRoot?.querySelector('.uav-error')?.textContent || 'a view that is ' + v.getAttribute('state')),
    ];
  }, any);
  if (waiting.length) throw new Error(`still to come: ${waiting[0]}, and ${waiting.length - 1} more`);
}, { timeout: 240_000, interval: 250 });

/* The bench as it is deployed. Each page opens, every view on it is drawn, and nothing is reported. */
describe('the bench', () => {
  for (const at of [...Object.keys(PAGES), 'parts.html?sample=stacked&scenario=no-prior&height=100&patterns=on']) it(`opens ${at}`, async ({ open }) => {
    const { page } = await open(inject('bench') + at, { reducedMotion: 'reduce' });
    // The tokens' page has no view.
    await drawn(page, at !== 'tokens.html');
  });
});
