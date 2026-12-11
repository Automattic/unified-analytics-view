import { boardSelect, filterSaid, type Query } from '@unified-analytics/core';
import { defineUaBoard, type BoardChange, type UaBoard } from '@unified-analytics/dom';
import { boardSamples, catalog, runQuery, type Scenario } from '@unified-analytics/fixtures';
import { el } from './page.ts';
import { register } from './setup.ts';

/* A board on a page, as a host puts one: <ua-board> is handed the board, the catalog and the function that answers a
 * query (here the fixture engine), and does the rest. It lays its views out by the room it has, runs their queries,
 * and keeps the board as its views propose selections (reference, Decided 99). The page's controls are chrome: they
 * set the board's query, and the board is set again. */
register(); defineUaBoard();
const controls = document.querySelector<HTMLFormElement>('#controls')!, board = document.querySelector<UaBoard>('ua-board')!;
const filter = document.querySelector<HTMLElement>('#filter')!, state = document.querySelector<HTMLElement>('#state')!;
const scenario = () => (new FormData(controls).get('scenario') ?? 'typical') as Scenario;
document.querySelector('#title')!.textContent = boardSamples.traffic!.board.title ?? '';
board.catalog = catalog;
board.run = (q: Query) => runQuery(q, scenario());
board.board = boardSamples.traffic!.board;

// A control of the page's own for one view stands in that view's card: a child of the board, with the view's key for
// its slot. This one sets how many pages the Top pages view asks for, and sets the board again; only that view is
// asked again, since only its query changed.
const top = el('span', 'top-switch');
top.slot = 'Top pages'; top.setAttribute('role', 'group'); top.setAttribute('aria-label', 'Pages to show');
const shown = () => board.board?.views.find((v) => v.title === 'Top pages')?.query?.limit;
for (const n of [5, 10]) {
  const b = Object.assign(el('button', '', String(n)), { type: 'button' as const });
  b.addEventListener('click', () => {
    board.board = { ...board.board!, views: board.board!.views.map((v) => v.title === 'Top pages' ? { ...v, query: { ...v.query, limit: n } } : v) };
  });
  top.append(b);
}
board.append(top);

// What the board holds, said under it each time it is drawn.
board.addEventListener('ua-drawn', () => {
  const { where, ...rest } = board.board?.query ?? {}, said = filterSaid(where, catalog);
  filter.textContent = said ? 'Filtered to ' + said + '. ' : 'Nothing selected. Activate a row or a day, with a click or Enter, to filter the other views by it, and again to let it go. With Cmd or Ctrl it joins those picked; with Shift a run of days reaches to it.';
  if (said) filter.append(Object.assign(el('button', '', 'Let it all go'), { type: 'button', onclick: () => { board.board = { ...board.board!, query: rest }; } }));
  state.textContent = JSON.stringify(board.board, null, 2);
  for (const b of top.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.textContent) === shown()));
});
// The board folds a proposal in itself. A touch has no modifier to hold, so this page has a switch that makes every
// plain activation add to those picked: it takes the proposal over, as any host may, and sets the board it makes.
board.addEventListener('ua-change', (e) => {
  const { proposal } = (e as CustomEvent<BoardChange>).detail;
  if (!new FormData(controls).has('several') || (proposal.how ?? 'pick') !== 'pick') return;
  e.preventDefault();
  board.board = boardSelect(board.board!, { ...proposal, how: 'toggle' }, catalog);
});
controls.addEventListener('change', (e) => {
  if ((e.target as HTMLInputElement).name === 'scenario') { board.run = (q: Query) => runQuery(q, scenario()); return; }
  const form = new FormData(controls), { compare: _, ...rest } = board.board!.query ?? {};
  board.board = { ...board.board!, query: { ...rest, range: String(form.get('range')), ...(form.has('compare') && { compare: 'previous' as const }) } };
});
