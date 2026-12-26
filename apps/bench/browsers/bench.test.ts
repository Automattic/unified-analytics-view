import type { Page } from 'playwright';
import { describe, expect, inject, vi } from 'vitest';
import { PAGES } from '../vite.config.ts';
import { it } from './open.ts';

/** Wait until every view on the page is drawn, those in its frames and those inside another among them, and say how many
 * there are. One that is refused never is, and the wait ends in what it says. */
const drawn = (page: Page): Promise<number> => vi.waitFor(async () => {
  const { of, waiting } = await page.evaluate(() => {
    const views = (root: ParentNode): Element[] => [...root.querySelectorAll('ua-view')].flatMap((v) => [v, ...views(v.shadowRoot!)]);
    const pages = [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument!)], all = pages.flatMap(views);
    return { of: all.length, waiting: [...pages.filter((d) => d.readyState !== 'complete' || d.URL === 'about:blank').map((d) => 'the page ' + d.URL), ...all.filter((v) => v.getAttribute('state') !== 'drawn').map((v) => v.shadowRoot!.querySelector('.uav-error')?.textContent || 'a view that is ' + v.getAttribute('state'))] };
  });
  if (waiting.length) throw new Error(`${waiting.length} of ${of} are still to come, the first ${waiting[0]}`);
  return of;
}, { timeout: 240_000, interval: 250 });

/* The bench as it is deployed. Each page opens, every view on it is drawn, and nothing is reported. */
describe('the bench', () => {
  for (const at of [...Object.keys(PAGES), 'parts.html?sample=stacked&scenario=no-prior&height=100&patterns=on']) it(`opens ${at}`, async ({ open }) => {
    const { page } = await open(inject('bench') + at, { reducedMotion: 'reduce' });
    // The tokens' page has no view.
    expect(await drawn(page) > 0).toBe(at !== 'tokens.html');
  });
});
