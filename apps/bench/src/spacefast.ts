import type { Board, Query } from '@unified-analytics/core';
import { defineUaBoard, type UaBoard } from '@unified-analytics/dom';
import { apiQuery, catalogOf, query, resultFor, type ApiCatalog, type ApiQuery, type ApiResult } from '@unified-analytics/spacefast';
import catalogAnswer from '../../../test/fixtures/spacefast/catalog.response.json';
import trends from '../../../test/fixtures/spacefast/trends.response.json';
import breakdowns from '../../../test/fixtures/spacefast/breakdowns.response.json';
import trendsAsked from '../../../test/fixtures/spacefast/trends.request.json';
import breakdownsAsked from '../../../test/fixtures/spacefast/breakdowns.request.json';
import { register } from './setup.ts';

/* A board as an agent writes it for Spacefast, before any answer: its views' queries are the API's own. The adapter
 * makes them views' queries and the API's catalog the board's, and `run` asks the API again in its terms. The answers
 * here are the ones the API's contract records (spacefast/monorepo, packages/common/fixtures/analytics-query), each
 * looked up by the question that was asked for it, so this page is the whole way round but for the network. */
register(); defineUaBoard();
const board = document.querySelector<UaBoard>('ua-board')!, written = document.querySelector<HTMLTextAreaElement>('#written')!;
const refused = document.querySelector<HTMLElement>('#refused')!, asked = document.querySelector<HTMLElement>('#asked')!;
const apiCatalog = catalogAnswer.data as ApiCatalog;
const answers = [...trends.data.results, ...breakdowns.data.results] as unknown as ApiResult[];
const requests = [...trendsAsked.queries, ...breakdownsAsked.queries] as ApiQuery[];

/** What an agent writes: a title, and for each view a title, a preset where it wants one, and the API's query. */
interface Written { title: string; views: { title: string; use?: string; query: ApiQuery }[] }
const agent: Written = { title: 'This site, written ahead', views: [
  { title: 'Page views this week', query: { id: 'headline', metrics: ['page_views', 'unique_visitors_range', 'visitor_days', 'engaged_time', 'scroll_depth', 'bot_traffic'], window: '7d', compare: 'previous' } },
  { title: 'Traffic by day', use: 'line', query: { id: 'traffic', metrics: ['page_views', 'visitors', 'bot_traffic'], granularity: 'day', window: '30d' } },
  { title: 'Top pages', use: 'bar-list', query: { id: 'pages', metrics: ['page_views', 'engaged_time', 'scroll_depth'], dimensions: ['path'], window: '7d', limit: 10 } },
  { title: 'Countries', use: 'bar-list', query: { id: 'countries', metrics: ['page_views'], dimensions: ['country'], window: '30d', limit: 10 } },
] };

// The question each recorded answer was asked by, as apiQuery() would ask it, so a view's question finds its answer.
const same = (a: ApiQuery) => { const { id: _, ...rest } = a; return JSON.stringify(rest, Object.keys(rest).sort()); };
// Goals asks for money, which no view's query can say before its answer (query() refuses it), so it is left out.
const recorded = new Map(requests.flatMap((r) => { try { return [[same(apiQuery(query(r, apiCatalog), r.id)), answers.find((a) => a.id === r.id)!] as const]; } catch { return []; } }));
const log: string[] = [];
board.catalog = catalogOf(apiCatalog);
board.run = (q: Query, { key }) => {
  const ask = apiQuery(q, key);
  log.unshift(key + ': ' + JSON.stringify(ask));
  asked.textContent = log.slice(0, 12).join('\n');
  const answer = recorded.get(same(ask));
  if (!answer) throw new Error('The bench has the API\'s recorded answers, and none to this question. Spacefast would ask its API: ' + JSON.stringify(ask));
  return resultFor(q, answer);
};

function draw(): void {
  try {
    const w = JSON.parse(written.value) as Written;
    const next: Board = { spec: 'board/0', title: w.title, views: w.views.map((v) => ({ spec: 'view/0', title: v.title, ...(v.use && { use: v.use }), query: query(v.query, apiCatalog) })) };
    refused.textContent = '';
    board.board = next;
  } catch (e) { refused.textContent = (e as Error).message; }
}
written.value = JSON.stringify(agent, null, 2);
written.addEventListener('input', draw);
draw();
