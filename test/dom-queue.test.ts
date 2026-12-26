// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { FAMILY } from '../packages/dom/src/dots.ts';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';

// How a page of many views comes in: some to a frame, by what the frames before took (UaView.#flush). The clock here is
// the test's own, and only the views move it: each takes OWN ms to be measured, and the first of a frame lays the page
// out besides, which takes PAGE, more than a slice has while the screen is still coming in, and nothing on a small page.
defineUaView();
const OWN = 5, PAGE = 15, BELOW = 5000, all = { ...samples, ...moreSamples };
let clock = 0, page = PAGE, dirty = false, frames: FrameRequestCallback[] = [];

beforeEach(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (dirty) { dirty = false; clock += page; }
    if (this instanceof UaView) clock += OWN;
    return new DOMRect(0, this instanceof UaView ? Number(this.dataset.top) : 0, 800, 300);
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren(); frames = []; page = PAGE; });

/** Put so many views on the page at once, and give it frames until each is drawn: how many came in each. */
async function come(count: number, top: number): Promise<number[]> {
  const { spec } = all.total!, result = runQuery(spec.query, 'typical'), each: number[] = [];
  const views = Array.from({ length: count }, () => Object.assign(document.body.appendChild(new UaView()), { spec, result, catalog }));
  for (const v of views) v.dataset.top = String(top);
  dirty = true;
  await Promise.resolve();                                                  // the first come in the turn they were put there in
  for (let left = count; left; clock += 16) {
    const now = views.filter((v) => v.getAttribute('state') !== 'drawn').length;
    if (now < left) each.push(left - now);
    left = now; dirty = true;
    for (const fn of frames.splice(0)) fn(clock);
  }
  return each;
}

describe('a page of many views', () => {
  it('has the ones on screen come in a few to a frame, so that a line drawing in is not held up', async () => {
    const each = await come(20, 0);
    expect(each.reduce((a, b) => a + b)).toBe(20);
    expect(each.slice(0, 4)).toEqual([4, 1, 1, 1]);
    expect(each.slice(4).every((n) => n === 1)).toBe(true);
  });

  it('has them come in no more to a frame for having changed one at a time before, however quick each was', async () => {
    page = 0;
    for (let i = 0; i < 12; i++) expect(await come(1, 0)).toEqual([1]);
    page = PAGE;
    expect((await come(20, 0))[0]).toBeLessThan(3);
  });

  it('has the ones below it come in as many to a frame as 50 ms hold, once the screen has settled', async () => {
    const each = await come(120, BELOW), first = each.findIndex((n) => n > 1), most = Math.max(...each);
    expect(each.reduce((a, b) => a + b)).toBe(120);
    // One to a frame for as long as a line may be drawing on screen, and then as many as take 50 ms, or near it.
    expect(first * (PAGE + OWN + 16)).toBeGreaterThan(1400);
    expect(PAGE + most * OWN).toBeGreaterThan(40);
    expect(PAGE + most * OWN).toBeLessThan(65);
    // And the next to come on screen come as they did, from the first: a page that is handed new data is not held up.
    expect(await come(20, 0)).toEqual(Array(20).fill(1));
    // Nor is one that has been still for longer than a line takes to draw.
    clock += 60_000;
    expect(await come(20, 0)).toEqual(Array(20).fill(1));
  });

  // A page's faces: `faces` are declared, and one that is has come where `came`.
  const fonts = (over: object) => { const set = { asked: 0, faces: [] as { family: string }[], came: true, load: () => new Promise(() => {}), check: () => set.came, [Symbol.iterator]: () => (set.asked++, set.faces[Symbol.iterator]()), ...over }; Object.defineProperty(document, 'fonts', { configurable: true, value: set }); return set; };
  const inDots = () => document.body.lastElementChild!.shadowRoot!.querySelectorAll('[data-dots]').length;
  afterEach(() => { Reflect.deleteProperty(document, 'fonts'); });

  it('asks a page that has no face for a number once in a turn, and not for each copy the view keeps to measure by, and again in the next', async () => {
    const page = fonts({});
    await come(1, 0);
    expect([inDots(), page.asked]).toEqual([0, 1]);
    page.faces = [{ family: FAMILY }];
    await come(1, 0);
    expect([inDots(), page.asked]).toEqual([4, 2]);
  });

  it('has a face that comes as it is asked for in the turn it comes in: the copies are measured in it', async () => {
    const page = fonts({ faces: [{ family: FAMILY }], came: false, load: () => { page.came = true; return new Promise(() => {}); } });
    await come(1, 0);
    // The one that asked is set in it when it is answered, which this page never does.
    expect(inDots()).toBe(3);
  });
});
