import type { Locator, Page } from 'playwright';
import { describe, expect, inject } from 'vitest';
import type { Where } from '@unified-analytics/core';
import type { UaView } from '@unified-analytics/dom';
import { it } from './open.ts';

/* What a page does to a view, and a reader with it: the conditions of a host, on the host's page (host.ts). */
/** Show one sample, and hand back the view: a view it could give way to stands inside it, and is not this one. */
async function show(page: Page, name: string, room = {}): Promise<Locator> {
  await page.evaluate(([name, room]) => { host.show(name, room); return host.settled(); }, [name, room] as const);
  return page.locator('body > div:last-child > ua-view');
}

describe('a view in a host', () => {
  it('needs nothing that a strict content security policy refuses', async ({ open, expect }) => {
    const { page, said } = await open(inject('host') + '?policy');
    const refused = await page.evaluate(async () => {
      const refused: string[] = [], hear = (e: SecurityPolicyViolationEvent) => void refused.push(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`);
      document.addEventListener('securitypolicyviolation', hear);
      host.showAll({ width: 480 }); await host.settled();
      for (const v of host.shown.values()) v.toggleAttribute('table', true);
      await host.settled();
      for (const v of host.shown.values()) v.toggleAttribute('table', false);
      host.answer('no-prior'); await host.settled();
      return refused;
    });
    expect(refused).toEqual([]); expect(said).toEqual([]);
    // The policy is in force: a style in an attribute is refused, and that is said, if not at once.
    expect(await page.evaluate(() => { document.body.setAttribute('style', 'color: red'); return document.body.style.color; })).toBe('');
    await expect.poll(() => said.splice(0).length).toBeGreaterThan(0);
  });

  it('is drawn by the copy of the library that came first, where the page has two', async ({ open }) => {
    const { page, said } = await open(inject('host'));
    await page.evaluate(() => { (window as unknown as { first: unknown }).first = host.UaView; });
    await page.addScriptTag({ url: '/host.js?again', type: 'module' });
    // From here `host` is the second copy's: its sample, its answer and its catalog.
    const out = await page.evaluate(async () => {
      const { first } = window as unknown as { first: typeof host.UaView }, view = host.show('trend');
      await host.settled();
      return { copies: host.UaView !== first, defined: customElements.get('ua-view') === first, by: view instanceof first, state: view.getAttribute('state') };
    });
    expect(out).toEqual({ copies: true, defined: true, by: true, state: 'drawn' });
    expect(said.splice(0)).toEqual([expect.stringContaining('already defined on this page by another copy of this library')]);
  });

  it('reports nothing once a frame it stands in is taken away', async ({ open }) => {
    const { page, said } = await open(inject('host'));
    await page.evaluate(async () => {
      const frame = document.createElement('iframe'); frame.src = '/'; frame.width = '600'; frame.height = '500';
      await new Promise((loaded) => { frame.onload = loaded; document.body.append(frame); });
      // One the frame's own script made, and one the page made and put there.
      const inner = frame.contentWindow!.host, theirs = inner.show('trend'), ours = host.show('trend');
      await host.settled();
      host.watch.disconnect();                                           // the page's own, which would be left behind as a view's was
      frame.contentDocument!.body.append(ours.parentElement!);
      await inner.settled();
      if (![theirs, ours].every((v) => v.ownerDocument === frame.contentDocument && v.getAttribute('state') === 'drawn')) throw new Error('the frame did not draw both');
      frame.remove();
      await host.frames(20);
    });
    expect([...new Set(said)]).toEqual([]);
  });

  for (const room of [{ width: 480 }, { width: 250, height: 120 }]) it(`settles its labels again when a web font comes late, ${room.width} px wide`, async ({ open }) => {
    const { page } = await open(inject('host') + '?late', { reducedMotion: 'reduce' });
    // The face of the ticks is held back until every view is drawn without it. The number's own is not.
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route('**/ans-mono.woff2', async (route) => { await held; await route.continue(); });
    expect(await page.evaluate(async (room) => { host.showAll(room); await host.drawn(); await document.fonts.load('32px "Ans Mono Scroll"'); return document.fonts.status; }, room)).toBe('loading');
    release();
    const wrong = await page.evaluate(async (room) => {
      await host.settled();
      const late = host.looks();
      host.showAll(room); await host.settled();                          // and as they are drawn with the face there from the start
      return host.differs(host.looks(), late);
    }, room);
    expect(wrong).toEqual([]);
  });
});

/* What a reader does, by each way in. The filter a mark is is what the view proposes, and the host keeps it. */
describe('a reader', () => {
  /** The stacked bars, by the day, on a page that keeps what is picked, and the filters proposed so far. */
  async function stacked(page: Page) {
    const view = await show(page, 'stacked');
    await view.evaluate((v: UaView) => { v.addEventListener('ua-select', (e) => { v.selected = (e as CustomEvent<{ where: Where }>).detail.where; }); });
    const days = await view.evaluate((v: UaView) => [...new Set(v.result!.rows.map((r) => r['date.day']))]);
    return { view, days, points: view.locator('[data-hits] > [role="option"]'), readout: view.locator('.uav > .uav-readout'), kept: () => view.evaluate((v: UaView) => v.selected) };
  }

  it('with a pointer is told the point it is over, picks it, and is told nothing once it has left', async ({ open, expect }) => {
    const { page } = await open(inject('host')), { points, days, readout, kept } = await stacked(page);
    await expect.poll(() => readout.isVisible()).toBe(false);
    await points.nth(4).hover();
    await expect.poll(() => readout.innerText()).toMatch(/Visitors[^]*Desktop[^]*Mobile[^]*Tablet/);
    await points.nth(4).click();
    expect(await kept()).toEqual({ 'date.day': days[4] });
    await expect.poll(() => points.nth(4).getAttribute('aria-selected')).toBe('true');
    await page.mouse.move(1200, 700);
    await expect.poll(() => readout.isVisible()).toBe(false);
    expect(await kept()).toEqual({ 'date.day': days[4] });
  });

  it('with a finger is told the point it taps, and picks it with a second tap', async ({ open, expect }) => {
    const { page } = await open(inject('host'), { hasTouch: true }), { points, days, readout, kept } = await stacked(page);
    await points.nth(4).tap();
    await expect.poll(() => readout.isVisible()).toBe(true);
    expect(await kept()).toBe(null);
    await points.nth(4).tap();
    await expect.poll(kept).toEqual({ 'date.day': days[4] });
  });

  it('with the keyboard comes to the marks in one stop, walks them by the arrows, picks one with Enter and leaves with Escape', async ({ open, expect }) => {
    const { page } = await open(inject('host')), { view, days, readout, kept } = await stacked(page), holder = view.locator('[data-hits]');
    const at = () => holder.evaluate((el) => { const id = el.getAttribute('aria-activedescendant'); return id && (el.getRootNode() as ShadowRoot).getElementById(id)?.getAttribute('aria-label'); });
    await holder.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    expect(await at()).toMatch(/^Sep 10: Visitors \d+ \(Desktop \d+, Mobile \d+, Tablet \d+\)$/);
    expect(await readout.isVisible()).toBe(true);
    await page.keyboard.press('Enter');
    expect(await kept()).toEqual({ 'date.day': days[2] });
    // Up the bar, from the whole of it to its first series, which is picked with it.
    await page.keyboard.press('ArrowUp');
    expect(await at()).toMatch(/^Sep 10, Desktop: Visitors \d+; selected/);
    await page.keyboard.press('Escape');
    expect(await at()).toBeFalsy();
    expect(await readout.isVisible()).toBe(false);
  });

  it('who asks for the table has it in place of the marks, a row to each day', async ({ open }) => {
    const { page } = await open(inject('host')), { view, days } = await stacked(page), table = view.locator('.uav > .uav-table'), marks = view.locator('.uav-plot');
    expect([await table.isVisible(), await marks.isVisible()]).toEqual([false, true]);
    await view.evaluate((v) => { v.toggleAttribute('table', true); return host.settled(); });
    expect([await table.isVisible(), await marks.isVisible()]).toEqual([true, false]);
    expect(await table.locator('tbody tr').count()).toBe(days.length);
    await view.evaluate((v) => { v.toggleAttribute('table', false); return host.settled(); });
    expect([await table.isVisible(), await marks.isVisible()]).toEqual([false, true]);
  });

  it('who asks for less motion is shown none', async ({ open }) => {
    const moved = async (reducedMotion: 'reduce' | 'no-preference') => {
      // Out of sight a view does not move whatever is asked, so the screen holds them all.
      const { page } = await open(inject('host'), { reducedMotion, viewport: { width: 2400, height: 2400 } });
      return page.evaluate(async () => {
        host.showAll({ width: 250, height: 120, scenario: 'empty' }); await host.settled();
        // Looked for in every frame, until all are drawn: they are not all in one, and a motion can be over in the next.
        const seen = new Set<string>(); let drawn = false;
        host.answer('typical'); void host.drawn().then(() => { drawn = true; });
        while (!drawn) { await host.frames(1); for (const name of host.moving()) seen.add(name); }
        return [...seen];
      });
    };
    expect(await moved('reduce')).toEqual([]);
    expect((await moved('no-preference')).length).toBeGreaterThan(20);
  });

  it('of a map goes in to the country it clicks, and out again by the sea or by Escape', async ({ open, expect }) => {
    const { page } = await open(inject('host')), view = await show(page, 'map', { width: 640 }), map = view.locator('.uav-plot > svg').first(), brazil = map.locator('.uav-regions > path[data-row="BR"]');
    /** The most of the map's box that the country takes, across or down. */
    const share = async () => { const [a, b] = [(await brazil.boundingBox())!, (await map.boundingBox())!]; return Math.max(a.width / b.width, a.height / b.height); };
    const out = await share(), sea = (await map.boundingBox())!;
    expect(out).toBeLessThan(0.4);
    for (const leave of [() => page.mouse.click(sea.x + 3, sea.y + 3), () => page.keyboard.press('Escape')]) {
      await brazil.click();
      await expect.poll(share).toBeGreaterThan(0.6);
      await leave();
      await expect.poll(share).toBeCloseTo(out, 3);
    }
  });
});
