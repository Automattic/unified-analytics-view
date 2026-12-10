/* Labels: the words a view sets at a place in or about its marks. One set of rules says how every one of them gives
 * way where its room is short, whatever its layout and whatever it labels (reference, section 10.5 and Decided 94). A label is not
 * given up for being long or for standing near an edge: it is moved, then cut, then marked, and it goes only where
 * even its marker has no room.
 *
 * What a label says decides how far down those steps it may go (`says` on its node):
 *
 *   tick    one of a sample along an ordered axis: a scale's round numbers, the first, middle and last of a run of
 *           days, the edges of bins. The ones kept say where the rest are, and pointing at a mark says its own exactly.
 *           Whole, moved, or given up.
 *   name    words that are the one place something is named: a category, a series, a place round a circle, a node, a
 *           box, an author's note, a reference line's words. Whole, moved, cut, marked, and given up last.
 *   value   a figure said on its mark, which stands in for it, and whose readout says it. Whole, moved, or given up.
 *
 * A figure is never cut, since a cut figure reads as another ("201…" is no year): a name with no letter in it is whole,
 * moved or marked. A label is cut along its line and never across it, so in a stack (the names at the line ends, down
 * a Sankey's column) it is whole or marked.
 *
 * Pure: a surface measures its labels, in px, and hands them here with the room. The DOM's measured pass does, and
 * writes what this says. */

/** What a label may say, which is how far it may give way: the one source of `Says` and of the scene schema's enum
 * for it (test/scene-schema.test.ts compares them). */
export const SAYS = ['tick', 'name', 'value'] as const;
export type Says = (typeof SAYS)[number];
/** The steps a label gives way by, in order. */
export type LabelStep = 'whole' | 'moved' | 'cut' | 'marked' | 'gone';
/** The steps each kind of label may take, in order: it goes no further down than its room makes it. */
export const LABEL_STEPS: Readonly<Record<Says, readonly LabelStep[]>> = {
  tick: ['whole', 'moved', 'gone'],
  name: ['whole', 'moved', 'cut', 'marked', 'gone'],
  value: ['whole', 'moved', 'gone'],
};
/** The fewest characters a cut name keeps before its ellipsis. Shorter than that it says nothing a marker does not. */
export const LABEL_LEAST = 3;
/** Whether a label's words may be cut: they have a letter in them. One with none is a figure, a year or a count, and
 * a cut figure reads as another. */
export const cuttable = (text: string): boolean => /\p{L}/u.test(text);

/** A label on a line, as a surface measured it: along the line it is set on, in px. */
export interface Along {
  /** The point it is set at. */
  at: number;
  /** Its whole length along the line. */
  size: number;
  /** The share of its length that stands before `at`: 0 from it, 0.5 about it, 1 up to it. */
  anchor: number;
  says: Says;
  /** The least length it reads at, cut: its first LABEL_LEAST characters and an ellipsis. Absent where it may not be
   * cut: a figure, a tick, a value, or a label in a stack, which has no length to cut across its line. */
  least?: number;
  /** Its marker's length. Absent where it has no marker: a tick and a value are whole or gone. */
  mark?: number;
  /** Absent stays. A ranked label gives way before one with none, the higher its rank the sooner. */
  rank?: number;
}
/** Where a label stands once settled, along its line: the step it took, where it starts, and its length there. */
export interface Settled { step: LabelStep; lo: number; size: number }

/** Which spans to give up so that no two stand closer than `gap`. Unranked ones are placed first, and among equals the
 * two ends, then the rest in order. One that would meet a span already placed goes. What a tick and a value do once
 * moved, since neither is cut or marked. */
export function thin(spans: { lo: number; hi: number; rank?: number | undefined }[], gap = 6): boolean[] {
  const last = spans.length - 1, kept: { lo: number; hi: number }[] = [];
  const order = spans.map((_, i) => i).sort((a, b) => (spans[a]!.rank || 0) - (spans[b]!.rank || 0) || Number(a % last !== 0) - Number(b % last !== 0) || a - b);
  const gone = spans.map(() => false);
  for (const i of order) {
    const s = spans[i]!;
    if (kept.some((k) => s.lo < k.hi + gap && k.lo < s.hi + gap)) gone[i] = true; else kept.push(s);
  }
  return gone;
}

/** An even sample of spans that stand clear of one another by `gap`: the first, and every one so many after it,
 * as few between as will do. Unranked names are sampled so, since a sample at one step says where the rest are. */
function every(spans: { lo: number; hi: number }[], gap: number): number[] {
  for (let k = 1; k <= spans.length; k++) {
    const kept = spans.map((_, j) => j).filter((j) => j % k === 0);
    if (kept.every((j, n) => !n || spans[j]!.lo >= spans[kept[n - 1]!]!.hi + gap)) return kept;
  }
  return spans.length ? [0] : [];
}

/** Split `room` between a label's need on one side and its neighbour's on the other: each has what it needs where both
 * fit, and the slack is shared. Where they do not, each has at least half, and whatever the other does not need. */
function split(room: number, a: number, b: number): [number, number] {
  if (a + b <= room) { const slack = (room - a - b) / 2; return [a + slack, b + slack]; }
  const one = a < room / 2 ? a : b < room / 2 ? room - b : room / 2;
  return [one, room - one];
}

/** Settle the labels on one line, every one of them by the rules above, inside `room` (its two ends, in px) and no two
 * closer than `gap`. A label is moved first: it stands as near its own place as the room and its neighbours let it,
 * and always over the point it is set at, so a label is never moved off what it labels. A tick or a value that is
 * still too long, or would meet one already kept, is given up, the ranked first and the ends last. A name shares the
 * line with its neighbours: where two meet, each has at least half the room between them and whatever the other does
 * not need, and is cut to that. One whose share is under its least is marked and gives the rest of its room back, and
 * the names that then have more are settled again. A marker with no room is the one thing given up.
 * A name is marked before any marker is given up, and of those, the ranked first, then the one with the least room,
 * then the later. A marker stands in only where it costs no name: where an even sample of the line's names, whole,
 * keeps more of them read, or any marker would be given up, the sample stands instead and the ones kept are settled
 * again. So a line of names is read and marked, or sampled, never marked in some places and empty in others. */
export function settle(labels: Along[], room: [number, number], gap = 0, sampled = false): Settled[] {
  const [lo, hi] = room, out: Settled[] = labels.map((l) => ({ step: 'whole', lo: l.at - l.anchor * l.size, size: l.size }));
  const place = (i: number, size: number, from: number, to: number): Settled => {
    const l = labels[i]!, own = l.at - l.anchor * size, at = Math.min(Math.max(own, from), to - size);
    return { step: Math.abs(at - (l.at - l.anchor * l.size)) > 0.5 ? 'moved' : 'whole', lo: at, size };
  };

  // Ticks and values: moved inside the room, then thinned. Whole, or not at all.
  const firm = labels.map((l, i) => i).filter((i) => labels[i]!.says !== 'name' || labels[i]!.mark == null);
  const spans = firm.map((i) => place(i, labels[i]!.size, lo, hi));
  const gone = thin(spans.map((s, j) => ({ lo: s.lo, hi: s.lo + s.size, rank: labels[firm[j]!]!.rank })), gap);
  firm.forEach((i, j) => { out[i] = gone[j] || spans[j]!.size > hi - lo + 0.5 ? { step: 'gone', lo: spans[j]!.lo, size: 0 } : spans[j]!; });

  // Names, by how much of the line each would have: its whole length until it is marked, and its marker's after.
  const names = labels.map((_, i) => i).filter((i) => !firm.includes(i)).sort((a, b) => labels[a]!.at - labels[b]!.at || a - b);
  const marked = new Set<number>(), lost = new Set<number>();
  for (;;) {
    const live = names.filter((i) => !lost.has(i)), want = (i: number) => (marked.has(i) ? labels[i]!.mark! : labels[i]!.size);
    const share = (need: (i: number, side: 0 | 1) => number) => {
      const before = live.map(() => 0), after = live.map(() => 0);
      if (live.length) { before[0] = labels[live[0]!]!.at - lo; after[live.length - 1] = hi - labels[live[live.length - 1]!]!.at; }
      for (let j = 0; j + 1 < live.length; j++) {
        const a = live[j]!, b = live[j + 1]!;
        [after[j], before[j + 1]] = split(labels[b]!.at - labels[a]!.at - gap, need(a, 1), need(b, 0));
      }
      return { before, after };
    };
    // Once by where each stands, and once more with a side short of room asking the other side for what it lacks.
    const anchored = (i: number, side: 0 | 1) => (side ? 1 - labels[i]!.anchor : labels[i]!.anchor) * want(i);
    const first = share(anchored);
    const { before, after } = share((i, side) => { const j = live.indexOf(i), other = side ? first.before[j]! : first.after[j]!; return Math.max(anchored(i, side), want(i) - Math.max(0, other)); });
    // The names that cannot stand as they are: each is marked, or a marker given up, one at a time, the first to give way first.
    const short = live.map((i, j) => ({ i, room: before[j]! + after[j]! })).filter(({ i, room: r }) => r < (marked.has(i) ? labels[i]!.mark! : Math.min(labels[i]!.least ?? Infinity, labels[i]!.size)) - 0.5);
    if (!short.length) {
      live.forEach((i, j) => {
        const r = before[j]! + after[j]!, size = marked.has(i) ? labels[i]!.mark! : Math.min(labels[i]!.size, r), s = place(i, size, labels[i]!.at - before[j]!, labels[i]!.at + after[j]!);
        out[i] = marked.has(i) ? { ...s, step: 'marked' } : size < labels[i]!.size - 0.5 ? { ...s, step: 'cut' } : s;
      });
      for (const i of lost) out[i] = { step: 'gone', lo: labels[i]!.at, size: 0 };
      if (sampled || !marked.size) return out;
      // A line keeps as many names that can be read as it can. Where an even sample of them, whole, as ticks are
      // sampled, would keep more than marking does (24 hours on a short axis), or a marker would be given up, which
      // would say nothing of the names between, the sample stands, and each name kept is settled again with its new
      // neighbours. Otherwise every name is read or marked where it is.
      const spans = names.map((i) => { const s = place(i, labels[i]!.size, lo, hi); return { lo: s.lo, hi: s.lo + s.size, rank: labels[i]!.rank }; });
      const dropped = names.some((i) => labels[i]!.rank) ? thin(spans, gap) : null;
      const keep = dropped ? names.filter((_, j) => !dropped[j]) : every(spans, gap).map((j) => names[j]!);
      const again = settle(keep.map((i) => labels[i]!), room, gap, true), read = (all: Settled[]) => all.filter((x) => x.step !== 'marked' && x.step !== 'gone').length;
      if (!lost.size && read(again) <= read(names.map((i) => out[i]!))) return out;
      names.forEach((i) => { out[i] = { step: 'gone', lo: labels[i]!.at, size: 0 }; });
      keep.forEach((i, j) => { out[i] = again[j]!; });
      return out;
    }
    const worst = short.sort((a, b) => Number(marked.has(a.i)) - Number(marked.has(b.i)) || (labels[b.i]!.rank || 0) - (labels[a.i]!.rank || 0) || a.room - b.room || b.i - a.i)[0]!.i;
    if (marked.has(worst)) lost.add(worst); else marked.add(worst);
  }
}

/** Where to set labels in a stack, each `sizes[i]` long across its line, so that they stand clear of one another
 * inside `room`: every one as near its own place (`ys`, its middle) as that allows, pushed down from the first and then
 * back up from the far end. Null for one there is no room for; the last go first. */
export function apart(ys: number[], sizes: number | number[], room: number): (number | null)[] {
  const size = (i: number) => (typeof sizes === 'number' ? sizes : sizes[i]!);
  const sorted = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!);
  // As many as the room holds: from the middle of the first to the middle of the last, each pair half of each apart.
  let used = 0, n = sorted.length ? 1 : 0;
  for (; n < sorted.length; n++) { used += (size(sorted[n - 1]!) + size(sorted[n]!)) / 2; if (used > room) break; }
  const order = sorted.slice(0, n), at: (number | null)[] = ys.map(() => null);
  order.reduce((least, i, j) => { at[i] = Math.max(ys[i]!, least + (j ? (size(order[j - 1]!) + size(i)) / 2 : 0)); return at[i]!; }, -Infinity);
  order.slice().reverse().reduce((most, i, j, all) => { at[i] = Math.min(at[i]!, most - (j ? (size(all[j - 1]!) + size(i)) / 2 : 0)); return at[i]!; }, room);
  return at;
}

/** Settle the labels of a stack, as `apart` places them: whole where there is room for each, and where there is not,
 * the ones it left out are marked, at their marker's size across, and placed again with the rest. Where a marker would
 * have no room, none is marked, and the ones left out are given up. `marks[i]` is absent for a label that has no marker. Each is where its middle stands, or null where it goes. */
export function stack(ys: number[], sizes: number[], marks: (number | undefined)[], room: number): { at: number | null; marked: boolean }[] {
  const whole = apart(ys, sizes, room);
  if (whole.every((y) => y != null)) return whole.map((at) => ({ at, marked: false }));
  const marked = whole.map((y, i) => y == null && marks[i] != null);
  const some = apart(ys, sizes.map((s, i) => (marked[i] ? marks[i]! : s)), room);
  // Marked all or none, as a line's names are: where a marker would be given up, the whole ones stand as apart left them.
  if (marked.some((m, i) => m && some[i] == null)) return whole.map((at) => ({ at, marked: false }));
  return some.map((at, i) => ({ at, marked: at != null && marked[i]! }));
}
