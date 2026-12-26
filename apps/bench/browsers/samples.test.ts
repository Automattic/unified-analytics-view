import { describe, expect, inject } from 'vitest';
import { it } from './open.ts';

/* Every sample there is, in a page with no theme, where the element falls back, and in one with the repository's. How a
 * view stands is held to depend on its room and its data alone, and never on what the view was before. */

for (const [page, query] of [['with no theme', ''], ['with the theme', '?theme']] as const) describe(`every sample, ${page}`, () => {
  it('stands as one drawn in sight does once it is shown, where it was drawn hidden', async ({ open }) => {
    const { page } = await open(inject('host') + query, { reducedMotion: 'reduce' });
    const wrong = await page.evaluate(async () => {
      document.body.hidden = true; host.showAll(); await host.settled();
      document.body.hidden = false; await host.settled();
      const shown = host.looks();
      host.showAll(); await host.settled();
      return host.differs(host.looks(), shown);
    });
    expect(wrong).toEqual([]);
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
