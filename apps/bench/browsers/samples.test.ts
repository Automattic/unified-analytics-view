import { describe, expect, inject } from 'vitest';
import { it } from './open.ts';

/* Every sample there is, in a page with no theme, where the element falls back, and in one with the repository's. Each
 * is drawn in every room and in every state of its data, and how it stands is held to depend on those alone: never on
 * what the view was before. */
const WIDTHS = [480, 346, 250, 170, 120, 80, 54];

for (const [page, query] of [['with no theme', ''], ['with the theme', '?theme']] as const) describe(`every sample, ${page}`, () => {
  for (const height of [null, 120]) it(`stands at every width as one drawn there does, ${height ? `in a box ${height} px tall` : 'as tall as it asks'}`, async ({ open }) => {
    const { page } = await open(inject('host') + query, { reducedMotion: 'reduce' });
    const wrong = await page.evaluate(async ({ widths, height }) => {
      const drawn = new Map<number, ReturnType<typeof host.looks>>(), out: string[] = [];
      for (const width of widths) { host.showAll({ width, height }); await host.settled(); drawn.set(width, host.looks()); }
      // The last ones drawn are the narrowest: they are widened, and then narrowed again.
      for (const width of [...widths].reverse().concat(widths)) {
        host.resize(width); await host.settled();
        out.push(...host.differs(drawn.get(width)!, host.looks()).map((d) => `at ${width} px, ${d}`));
      }
      return out;
    }, { widths: WIDTHS, height });
    expect(wrong).toEqual([]);
  });

  it('stands as one drawn in sight does once it is shown, where it was drawn hidden', async ({ open }) => {
    const { page } = await open(inject('host') + query, { reducedMotion: 'reduce' });
    const wrong = await page.evaluate(async () => {
      document.body.hidden = true; host.showAll(); await host.settled();
      if ([...host.shown.values()].some((view) => view.getClientRects().length)) throw new Error('a view that is to be hidden has a box');
      document.body.hidden = false; await host.settled();
      const shown = host.looks();
      host.showAll(); await host.settled();
      return host.differs(host.looks(), shown);
    });
    expect(wrong).toEqual([]);
  });

  it('says what a point is in a tooltip as tall as its words', async ({ open }) => {
    const { page } = await open(inject('host') + query, { reducedMotion: 'reduce' });
    const { said, wrong } = await page.evaluate(async () => {
      const said: string[] = [], wrong: string[] = [];
      host.showAll(); await host.settled();
      for (const [name, view] of host.shown) {
        const points = view.shadowRoot!.querySelectorAll('.uav-body [data-row]'), tip = view.shadowRoot!.querySelector<HTMLElement>('.uav-readout');
        points[points.length >> 1]?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        if (!tip?.getClientRects().length) continue;
        const words = document.createRange(); words.selectNodeContents(tip);
        const tall = tip.getBoundingClientRect().height, of = words.getBoundingClientRect().height, em = parseFloat(getComputedStyle(tip).fontSize);
        said.push(name); if (tall > of + em) wrong.push(`${name}: ${tall} px for ${of} px of words`);
      }
      return { said, wrong };
    });
    expect(wrong).toEqual([]);
    expect(said).toContain('stacked');
  });

  // A view out of sight does not move, so the ones that are to move are boxes, on a screen that holds them all.
  for (const [how, room, screen] of [
    ['at once', { width: 480 }, { reducedMotion: 'reduce' }],
    ['once its marks have moved', { width: 250, height: 120 }, { viewport: { width: 2400, height: 2400 } }],
  ] as const) it(`stands ${how} as one drawn with its data does, when it is given new data`, async ({ open }) => {
    const { page } = await open(inject('host') + query, screen);
    const wrong = await page.evaluate(async (room) => {
      const states = ['typical', 'no-prior', 'empty'] as const, drawn = new Map<string, ReturnType<typeof host.looks>>(), out: string[] = [];
      for (const scenario of states) { host.showAll({ ...room, scenario }); await host.settled(); drawn.set(scenario, host.looks()); }
      for (const scenario of [...states, 'no-prior', 'typical'] as const) {
        host.answer(scenario); await host.settled();
        out.push(...host.differs(drawn.get(scenario)!, host.looks()).map((d) => `with ${scenario} data, ${d}`));
      }
      return out;
    }, room);
    expect(wrong).toEqual([]);
  });
});
