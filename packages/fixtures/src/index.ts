import { holds, inProgressNote, type Board, type Catalog, type Query, type Result, type Row, type Spec } from '@unified-analytics/core';
import { registerLink } from '@unified-analytics/flow';
import { registerGeo, type Shapes } from '@unified-analytics/geo';
import { registerPartition } from '@unified-analytics/partition';
import shapes from './countries.json' with { type: 'json' };   // the attribute is for Node, which the agent's server and the capture run on
import hexes from './tiles-hex.json' with { type: 'json' };
import squares from './tiles-square.json' with { type: 'json' };

/** Boundary shapes for the `geo` mark: 123 countries. A shape's id is its ISO 3166-1 alpha-2 code in capitals, which is
 * the value the `country` dimension has for it, and its name is beside it in `properties.name`. Somaliland has no code
 * of its own, so it has a name and no id: it is drawn, and no row can be its. Natural Earth's 1:110m countries, by way of world-atlas 2.0.2, as they are
 * drawn there, islands and all, to a tenth of a degree (scripts/countries.mjs writes the file). Which countries is still a
 * fixture's choice: those under 6 square degrees are left out, and Antarctica, so a sample has rows with no shape. Not for a product. */
export const countries: Shapes = shapes;
// Handed to the mark here, as a product would at startup, so every sample resolves wherever the fixtures are loaded.
registerGeo(countries);
// The `link` mark is handed nothing. It is registered here for the same reason.
registerLink();

/** The same countries as equal tiles, squares and hexagons, each roughly where its country is: one for every country
 * above that has a code, under the same id and name, on a flat sheet (`planar`) and so drawn with no map projection.
 * scripts/tiles.mjs works out where each goes and writes both files. Nobody drew these grids, and one drawn by hand reads better. */
export const tiles: { square: Shapes; hex: Shapes } = { square: squares, hex: hexes };
// The same mark again, under a name for each set of shapes, since the registry holds one mark to a name and a spec may
// not say which shapes to draw. Each is a custom mark to the grammar's count. The preset names are working names.
registerGeo(tiles.square, { name: 'geo-tiles' });
registerGeo(tiles.hex, { name: 'geo-hexes' });
// The `partition` mark needs nothing handed to it. It is registered here for the same reason.
registerPartition();

/* Stands in for the query layer and the engines. Totals come from the
 * "engine", never from summing the rows a view happens to receive. */
export const catalog: Catalog = {
  metrics: {
    visitors:  { label: 'Visitors',    unit: 'count', polarity: 'up',   rangeTotal: 'sum of daily' },
    pageviews: { label: 'Page views',  unit: 'count', polarity: 'up',   rangeTotal: 'sum' },
    present:   { label: 'Present now', unit: 'count', polarity: 'none', instant: true },
    net_subscribers: { label: 'Net subscribers', unit: 'count', polarity: 'up', rangeTotal: 'sum' },
    revenue:   { label: 'Revenue',     unit: 'usd',   polarity: 'up',   rangeTotal: 'sum' },
    signups:   { label: 'Sign-ups',    unit: 'count', polarity: 'up',   rangeTotal: 'sum', domain: [0, 500], target: 400, bands: [200, 400] },
    page_conversion: { label: 'Conversion rate', unit: 'percent', polarity: 'up' },
    conversions:      { label: 'Conversions',     unit: 'count', polarity: 'up', rangeTotal: 'sum' },
    conversion_rate:  { label: 'Conversion rate', unit: 'ratio', polarity: 'up' },
    conversion_value: { label: 'Value',           unit: 'usd',   polarity: 'up', rangeTotal: 'sum' },
    response_time:    { label: 'Response time',   unit: 'ms',    polarity: 'down' },
    // For the Uncommon types (docs/archive/uncommon-coverage-plan.md, step 0). A share that runs up through the rows is a metric of
    // its own, in its own unit. An effect and a place in an embedding have no total: the engine sends null for each.
    errors:           { label: 'Errors',            unit: 'count', polarity: 'down', rangeTotal: 'sum' },
    errors_share:     { label: 'Cumulative share',  unit: 'ratio', polarity: 'none' },
    revenue_effect:   { label: 'Effect on revenue', unit: 'usd',   polarity: 'up' },
    embed_x:          { label: 'First component',   unit: 'count', polarity: 'none' },
    embed_y:          { label: 'Second component',  unit: 'count', polarity: 'none' },
    requests:         { label: 'Requests',          unit: 'count', polarity: 'none', rangeTotal: 'sum' },
    // How far two assumptions move together, from -1 to 1 (docs/archive/uncommon-coverage-plan.md, step 5). It has no total, and
    // no unit: a plain number is written as a count is. Its domain crosses zero, so it is painted on the diverging ramp.
    correlation:      { label: 'Correlation',       unit: 'count', polarity: 'none', domain: [-1, 1] },
    // Companions that are not in their metric's unit (docs/archive/uncommon-coverage-plan.md, step 3). The engine returns each
    // with its metric, and a query cannot ask for one by name. An entry under a companion's whole name says its unit:
    // a place among the values of the other dimension, and the share of the total held up to the end of a bin or a row.
    'visitors@rank':        { label: 'Rank',             unit: 'rank',  polarity: 'down' },
    'pageviews@cumulative': { label: 'Cumulative share', unit: 'ratio', polarity: 'none' },
    'errors@share':         { label: 'Cumulative share', unit: 'ratio', polarity: 'none' },
    // For step 4 of the same plan: answers to a survey, and a quantile of load time beside the one a normal curve would have. A quantile has no total.
    responses:        { label: 'Responses',         unit: 'count', polarity: 'none', rangeTotal: 'sum' },
    load_normal:      { label: 'Normal quantile',   unit: 's',     polarity: 'none' },
    load_quantile:    { label: 'Load time quantile', unit: 's',    polarity: 'none' },
  },
  dimensions: {
    'date.day': { label: 'Day',     type: 'time' },
    page:       { label: 'Page',    type: 'categorical' },
    channel:    { label: 'Channel', type: 'categorical' },
    device:     { label: 'Device',  type: 'categorical' },
    weekday:    { label: 'Weekday', type: 'categorical' },
    hour:       { label: 'Hour',    type: 'categorical' },
    load_time:  { label: 'Load time', type: 'number' },
    event:      { label: 'Event',   type: 'categorical' },
    step:       { label: 'Step',    type: 'categorical' },
    country:    { label: 'Country', type: 'categorical', values: 'country' },
    visitor_country: { label: 'Country', type: 'categorical', values: 'country' },
    'date.week': { label: 'Week',        type: 'time' },
    next_page:   { label: 'Next page',   type: 'categorical' },
    cause:       { label: 'Cause',       type: 'categorical' },
    factor:      { label: 'Factor',      type: 'categorical' },
    term:        { label: 'Search term', type: 'categorical' },
    intent:      { label: 'Intent',      type: 'categorical' },
    load_stem:   { label: 'Whole second', type: 'categorical' },
    landing:     { label: 'Landing',     type: 'categorical' },
    section:    { label: 'Section', type: 'categorical' },
    other_factor: { label: 'Other factor', type: 'categorical' },
    page_weight: { label: 'Page weight', type: 'number' },
    age:         { label: 'Age band',    type: 'categorical' },
    sex:         { label: 'Sex',         type: 'categorical' },
    question:    { label: 'Statement',   type: 'categorical' },
    answer:      { label: 'Answer',      type: 'categorical' },
    quantile:    { label: 'Quantile',    type: 'categorical' },
    came_from:   { label: 'Came from',   type: 'categorical' },
  },
};

export function seeded(seed: number) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Counts = { visitors: number; pageviews: number };
/** What a day has and a page does not: sign-ups less cancellations, which falls below zero, and takings, in another unit. */
type Daily = Counts & { net_subscribers: number; revenue: number; signups: number; response_time: number; responses: number };
const DAY = 86400000, TODAY = Date.UTC(2026, 9, 5);
const DAILY = (function () {
  // The first six samples draw from the first, in a fixed order. What came after them draws from the second, so adding to it moves none of their numbers.
  const rand = seeded(11), more = seeded(23), spend = seeded(37), join = seeded(41), slow = seeded(53);
  return Array.from({ length: 56 }, function (_, i) {
    const t = TODAY - (55 - i) * DAY, dow = new Date(t).getUTCDay();
    const season = [0.72, 1.06, 1.12, 1.1, 1.04, 0.96, 0.7][dow]!;
    const launch = i === 45 ? 1.55 : i === 46 ? 1.25 : 1;
    let visitors = Math.round((330 + i * 1.6) * season * launch * (0.92 + rand() * 0.16));
    let pageviews = Math.round(visitors * (2.1 + rand() * 0.5));
    const partial = i === 55;
    if (partial) { visitors = Math.round(visitors * 0.42); pageviews = Math.round(pageviews * 0.42); }
    const net_subscribers = Math.round((more() - 0.45) * 40 * (partial ? 0.42 : 1));
    const revenue = Math.round(visitors * (4 + spend() * 4));
    const signups = Math.round(visitors * (0.02 + join() * 0.02));
    // A response time is measured through the day, so a day has more to say of it than one number. The engine says
    // it all: where the day opened and closed, its least and its most, and the interval its mean is known to.
    const level = 400 + 50 * Math.sin(i / 4), open = Math.round(level + (slow() - 0.5) * 140), close = Math.round(level + (slow() - 0.5) * 140);
    const response_time = Math.round((open + close) / 2 + (slow() - 0.5) * 30), wide = Math.round(18 + slow() * 30);
    const times = { 'response_time@open': open, 'response_time@close': close, 'response_time@min': Math.min(open, close) - Math.round(30 + slow() * 90),
      'response_time@max': Math.max(open, close) + Math.round(40 + slow() * 160), 'response_time@lower': response_time - wide, 'response_time@upper': response_time + wide };
    // Its quartiles lie half way from the mean to each end, so a band of them is always inside the band of the least and the most.
    const quartiles = { 'response_time@p25': response_time - Math.round((response_time - times['response_time@min']) / 2), 'response_time@p75': response_time + Math.round((times['response_time@max'] - response_time) / 2) };
    // About one visitor in eight answers the survey. It draws on no seed, so every other figure is as it was.
    return { iso: new Date(t).toISOString().slice(0, 10), visitors, pageviews, net_subscribers, revenue, signups, response_time, responses: Math.round(visitors * 0.12), times: { ...times, ...quartiles }, partial };
  });
})();
const PAGES: (Counts & { page: string; prev: Counts | null })[] = [
  { page: '/',                                pageviews: 4820, visitors: 2610, prev: { pageviews: 4410, visitors: 2380 } },
  { page: '/pricing',                         pageviews: 2960, visitors: 1705, prev: { pageviews: 2310, visitors: 1390 } },
  { page: '/blog/launch-notes',               pageviews: 2105, visitors: 1622, prev: { pageviews: 640,  visitors: 488 } },
  { page: '/docs/getting-started',            pageviews: 1730, visitors: 901,  prev: { pageviews: 1802, visitors: 940 } },
  { page: '/changelog',                       pageviews: 940,  visitors: 612,  prev: { pageviews: 1010, visitors: 655 } },
  { page: '/about',                           pageviews: 610,  visitors: 498,  prev: { pageviews: 580,  visitors: 470 } },
  { page: '/blog/analytics-without-cookies',  pageviews: 455,  visitors: 371,  prev: null },
  { page: '/contact',                         pageviews: 290,  visitors: 244,  prev: { pageviews: 310,  visitors: 262 } },
];
const CHANNELS: [string, number, number][] = [['Search', 0.41, 0.44], ['Direct', 0.28, 0.29], ['Social', 0.14, 0.13], ['AI assistants', 0.08, 0.04], ['Email', 0.06, 0.07], ['Other', 0.03, 0.03]];
const DEVICES: [string, number, number][] = [['Desktop', 0.52, 0.55], ['Mobile', 0.41, 0.38], ['Tablet', 0.07, 0.07]];
// The week and the day, each in its own order: a quiet weekend, a working day that peaks before noon and an evening after it.
const shares = (names: string[], weights: number[]): [string, number, number][] => { const all = weights.reduce((s, w) => s + w, 0); return names.map((n, i) => [n, weights[i]! / all, weights[i]! / all]); };
const WEEKDAYS = shares(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], [1.06, 1.12, 1.1, 1.04, 0.96, 0.7, 0.72]);
const HOURS = shares(Array.from({ length: 24 }, (_, h) => (h % 12 || 12) + (h < 12 ? 'am' : 'pm')), Array.from({ length: 24 }, (_, h) => 0.15 + Math.exp(-((h - 11) ** 2) / 18) + 0.6 * Math.exp(-((h - 20) ** 2) / 8)));
// A dimension whose values divide a total: each value's share of it, now and in the period before.
const MIX: Record<string, [string, number, number][]> = { channel: CHANNELS, device: DEVICES, weekday: WEEKDAYS, hour: HOURS };
// Dimensions with an order of their own. Asked for alone, each is answered in it, as days and bins are, and not ranked:
// the week from Monday and the day from midnight. A rose and a clock are drawn in the order they come.
const OWN_ORDER = ['weekday', 'hour'];
// Where visitors are, as the engine sends a country: its ISO 3166-1 alpha-2 code, in capitals.
MIX.country = [['US', 0.31, 0.33], ['IN', 0.12, 0.1], ['GB', 0.09, 0.1], ['DE', 0.08, 0.08], ['BR', 0.07, 0.06], ['CA', 0.06, 0.06], ['FR', 0.05, 0.05],
  ['AU', 0.045, 0.05], ['JP', 0.04, 0.04], ['ES', 0.035, 0.035], ['MX', 0.03, 0.03], ['ID', 0.025, 0.02], ['NG', 0.02, 0.015], ['ZA', 0.015, 0.015], ['SE', 0.01, 0.015]];
// Every country the tracker saw, as real data has them: small ones the fixture's shapes leave out (Singapore, Malta and
// Bahrain), and one it could not place, which arrives as an empty string.
MIX.visitor_country = [...MIX.country, ['SG', 0.012, 0.01], ['MT', 0.006, 0.006], ['BH', 0.004, 0.004], ['', 0.008, 0.008]];
// Who visits, by age and by sex, and a survey: five statements, each answered on five steps from one end to the other.
// All four are in an order of their own, which is the answer's order however the counts fall.
MIX.age = shares(['18–24', '25–34', '35–44', '45–54', '55–64', '65+'], [14, 27, 24, 17, 11, 7]);
MIX.sex = [['Female', 0.51, 0.5], ['Male', 0.49, 0.5]];
MIX.question = shares(['Easy to set up', 'Clear reports', 'Fast enough', 'Good value', 'Would recommend'], [1, 1, 1, 1, 1]);
MIX.answer = shares(['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'], [8, 14, 20, 36, 22]);
// These four keep their order as the outer one of a pair too, which `OWN_ORDER`'s two do not: as the outer one those are answered as they were before.
const ORDERED = ['age', 'sex', 'question', 'answer'];
// Where one dimension's mix is not the same under every value of another: the weights of the inner one's values, by the
// outer one's value. Older visitors are more often women here, and each statement is agreed with to its own degree.
const TILT: Record<string, Record<string, number[]>> = {
  sex: { '18–24': [0.45, 0.55], '25–34': [0.47, 0.53], '35–44': [0.5, 0.5], '45–54': [0.52, 0.48], '55–64': [0.56, 0.44], '65+': [0.61, 0.39] },
  answer: { 'Easy to set up': [4, 9, 15, 40, 32], 'Clear reports': [6, 12, 22, 38, 22], 'Fast enough': [10, 18, 24, 32, 16], 'Good value': [14, 22, 26, 26, 12], 'Would recommend': [5, 8, 17, 34, 36] },
};
// Where a visitor goes from a page: the same pages again, so the pairs make a square.
MIX.next_page = shares(PAGES.map((p) => p.page), PAGES.map((p) => p.visitors));
// The part of the site a visit lands in. With `channel` it is a flow: where visitors come from, and where they arrive.
MIX.landing = [['Home', 0.3, 0.31], ['Blog', 0.26, 0.22], ['Docs', 0.2, 0.22], ['Pricing', 0.16, 0.17], ['Changelog', 0.08, 0.08]];
// The site's sections, which divide the whole as a channel does, and the pages each one holds, by weight: a hierarchy of
// two levels. A page is in one section, so a query by section and then page returns a row for each page, and not a
// row for every pair. Only that query reads these: a query by page alone is still the eight pages above.
MIX.section = [['Marketing', 0.42, 0.44], ['Blog', 0.27, 0.22], ['Docs', 0.21, 0.24], ['Changelog', 0.1, 0.1]];
const SECTION_PAGES: Record<string, [string, number][]> = {
  Marketing: [['/', 48], ['/pricing', 30], ['/about', 9], ['/customers', 7], ['/contact', 6]],
  Blog:      [['/blog/launch-notes', 44], ['/blog/analytics-without-cookies', 21], ['/blog/a-year-in-numbers', 16], ['/blog', 12], ['/blog/hiring', 7]],
  Docs:      [['/docs/getting-started', 46], ['/docs/api', 27], ['/docs/install', 18], ['/docs/faq', 9]],
  Changelog: [['/changelog', 78], ['/changelog/2026', 22]],
};
// What a page has and a day does not: the share of its visitors who convert, in percent. A rate is the engine's to work out, and does not add up.
const RATES: Record<string, number> = { '/': 2.1, '/pricing': 5.8, '/blog/launch-notes': 1.2, '/docs/getting-started': 3.4, '/changelog': 0.9, '/about': 1.6, '/blog/analytics-without-cookies': 2.7, '/contact': 4.4 };
const RATE = 2.6;
// A page's response time in milliseconds, as the engine states it: its mean, then each companion of it. The least, the
// quartiles and the most, and the interval the mean is known to. No view works out a quantile.
const TIME_FIELDS = ['', '@min', '@p25', '@p50', '@p75', '@max', '@lower', '@upper'];
const TIMES: Record<string, number[]> = {
  '/':                               [412, 120, 290, 380, 490, 1180, 396, 428],
  '/pricing':                        [468, 140, 320, 430, 560, 1420, 441, 495],
  '/blog/launch-notes':              [655, 180, 430, 590, 800, 2350, 612, 698],
  '/docs/getting-started':           [530, 150, 360, 480, 650, 1760, 492, 568],
  '/changelog':                      [345, 110, 250, 320, 410, 940,  318, 372],
  '/about':                          [298, 100, 220, 280, 350, 760,  266, 330],
  '/blog/analytics-without-cookies': [720, 210, 470, 640, 890, 2600, 648, 792],
  '/contact':                        [384, 130, 270, 350, 450, 1050, 331, 437],
};
const TIME: Cell = [436, 451];
// Load time in seconds, in bins half a second wide: the weight of each, with a long tail.
const LOAD = { width: 0.5, weights: [2, 9, 21, 30, 27, 20, 14, 10, 7, 5, 4, 3, 2, 2, 1, 1] };
// Load time by device: a phone's pages come later than a desktop's, so the three are spread about different seconds.
// The weight of each device in each bin of load time: its share of visitors, along a curve about its own middle.
TILT.device = Object.fromEntries(LOAD.weights.map((_, i) => [String(i * LOAD.width), [[0.52, 1.5], [0.41, 3], [0.07, 2]].map(([share, mid]) => share! * Math.exp(-((i * LOAD.width - mid!) ** 2) / 7.5))]));
// Dimensions held as a table: a row per value, each metric now and in the period before, and the engine's own totals.
// A rate is the engine's, row by row and over the whole: no view divides to get one, and it is not the sum of its rows.
// Events are ranked as pages are. Steps come back in their own order, which is what makes them a funnel.
// `also` is what the engine says of a row beside its metrics: companions of a metric or of the dimension itself, by the
// row's name. `split` is a second dimension the table may be asked by, and the value of it each row falls under.
type Cell = [now: number | null, before: number | null];
// Search terms set out in two components of an embedding, about the centre of the intent each falls under.
const INTENTS: [string, number, number, string[]][] = [
  ['Pricing', -0.55, 0.4,  ['pricing', 'plans', 'free trial', 'discount code', 'enterprise pricing', 'cost per seat', 'billing', 'refund policy']],
  ['How to',  0.5,   0.45, ['getting started', 'install snippet', 'api keys', 'export csv', 'custom events', 'webhooks', 'sso setup', 'data retention']],
  ['Privacy', 0.05,  -0.5, ['cookieless analytics', 'gdpr', 'consent banner', 'ip anonymisation', 'privacy policy', 'data residency', 'do not track', 'ccpa']],
];
const spread = seeded(71), near = (c: number) => Math.round((c + (spread() - 0.5) * 0.5) * 100) / 100;
const TERMS = INTENTS.flatMap(([intent, x, y, terms]) => terms.map((term) => ({ term, intent, x: near(x), y: near(y) })));
// Conversions by event, now and before: their count, their rate and their value.
const EVENTS: [string, ...Cell[]][] = [
  ['Add to cart',       [1310, 1180], [0.124, 0.125], [48200, 43100]],
  ['Newsletter signup', [842, 610],   [0.08, 0.065],  [4210, 3050]],
  ['Checkout started',  [655, 690],   [0.062, 0.073], [39800, 41900]],
  ['Purchase',          [412, 371],   [0.039, 0.039], [31650, 27900]],
  ['Trial started',     [198, null],  [0.019, null],  [9900, null]],
  ['Contact form',      [96, 104],    [0.009, 0.011], [960, 1040]],
];
/** A step of the funnel that is an event: the visitors who reached it are the event's conversions, at the event's rate. */
const reached = (event: string): Cell[] => EVENTS.find(([name]) => name === event)!.slice(1, 3) as Cell[];
const pricing = PAGES.find((p) => p.page === '/pricing')!;
// Errors by cause, now and before, and the share of them all that the causes down to each one hold.
const CAUSES: [cause: string, now: number, before: number, share: number][] = [
  ['Timeout', 412, 380, 0.38], ['Not found', 268, 301, 0.627], ['Server error', 171, 164, 0.785], ['Bad gateway', 98, 120, 0.875],
  ['Forbidden', 61, 70, 0.932], ['Rate limited', 40, 52, 0.969], ['Other', 34, 33, 1],
];
const TABLES: Record<string, { fields: string[]; ranked: boolean; rows: [string, ...Cell[]][]; totals: Record<string, Cell>; also?: Record<string, Row>; split?: [dim: string, of: Record<string, string>] }> = {
  event: { fields: ['conversions', 'conversion_rate', 'conversion_value'], ranked: true, rows: EVENTS, totals: { conversions: [3513, 2955], conversion_rate: [0.212, 0.198], conversion_value: [134720, 116990] } },
  step: { fields: ['visitors', 'conversion_rate'], ranked: false, rows: [
    ['Visited the site',  [10531, 9437], [1, 1]],
    ['Viewed pricing',    [pricing.visitors, pricing.prev!.visitors], [0.162, 0.147]],
    ['Started checkout',  ...reached('Checkout started')],
    ['Purchased',         ...reached('Purchase')],
  ], totals: { conversion_rate: [0.039, 0.039] } },
  // Errors from the most to the fewest, and the share of them all that the rows down to each one hold. The engine adds it up.
  // The same share comes as a companion of the errors too, `errors@share`: the two ways an engine may send it.
  cause: { fields: ['errors', 'errors_share'], ranked: false, also: Object.fromEntries(CAUSES.map(([cause, , , share]) => [cause, { 'errors@share': share }])),
    rows: CAUSES.map(([cause, now, before, share]) => [cause, [now, before], [share, null]]),
    totals: { errors: [1, 2].map((at) => CAUSES.reduce((s, c) => s + (c[at] as number), 0)) as Cell, errors_share: [1, 1] } },
  // What revenue would gain or lose were each assumption at the low or the high end of its range, from the widest swing
  // to the narrowest. Signed, from the forecast as it stands. There is no total of them to give.
  factor: { fields: ['revenue_effect'], ranked: false, rows: [
    ['Conversion rate', [800, null]], ['Traffic', [250, null]], ['Average order', [250, null]], ['Refund rate', [-350, null]], ['Ad spend', [100, null]], ['Churn', [-150, null]],
  ], totals: { revenue_effect: [null, null] }, also: {
    'Conversion rate': { 'revenue_effect@low': -6200, 'revenue_effect@high': 7800 }, 'Traffic': { 'revenue_effect@low': -5100, 'revenue_effect@high': 5600 },
    'Average order': { 'revenue_effect@low': -3900, 'revenue_effect@high': 4400 }, 'Refund rate': { 'revenue_effect@low': -2600, 'revenue_effect@high': 1900 },
    'Ad spend': { 'revenue_effect@low': -1500, 'revenue_effect@high': 1700 }, 'Churn': { 'revenue_effect@low': -900, 'revenue_effect@high': 600 },
  } },
  term: { fields: ['embed_x', 'embed_y'], ranked: false, rows: TERMS.map((t) => [t.term, [t.x, null], [t.y, null]]), totals: { embed_x: [null, null], embed_y: [null, null] },
    split: ['intent', Object.fromEntries(TERMS.map((t) => [t.term, t.intent]))] },
  // Every twentieth of the load times, beside the same twentieth of a normal curve with their mean and spread: the two
  // columns of a Q-Q plot, worked out by the engine. The times have a long tail, so the last of them run away from the curve.
  quantile: { fields: ['load_normal', 'load_quantile'], ranked: false, rows: [
    [0.76, 1.1], [1.12, 1.25], [1.36, 1.4], [1.56, 1.52], [1.73, 1.65], [1.88, 1.78], [2.02, 1.9], [2.15, 2.02], [2.27, 2.15], [2.4, 2.28],
    [2.53, 2.42], [2.65, 2.58], [2.78, 2.75], [2.92, 2.95], [3.07, 3.2], [3.24, 3.5], [3.44, 3.9], [3.68, 4.5], [4.04, 5.6],
  ].map(([normal, own], i) => [(i + 1) * 5 + '%', [normal!, null], [own!, null]]), totals: { load_normal: [null, null], load_quantile: [null, null] } },
  // Load times to a tenth of a second, as a stem-and-leaf display has them: the whole seconds are the dimension, and the
  // tenths of each request under it are a companion of the dimension, a string the engine wrote.
  // ponytail: the leaves are the 28 days' and do not follow the range, as the counts do.
  load_stem: { fields: ['requests'], ranked: false, rows: [['0', [5, 4]], ['1', [9, 8]], ['2', [12, 13]], ['3', [7, 9]], ['4', [4, 3]], ['5', [2, 2]], ['6', [1, 0]]],
    totals: { requests: [40, 39] }, also: { '0': { 'load_stem@leaves': '4 6 7 8 9' }, '1': { 'load_stem@leaves': '0 1 2 2 4 5 7 8 9' }, '2': { 'load_stem@leaves': '0 0 1 1 2 3 3 4 5 6 8 9' },
      '3': { 'load_stem@leaves': '0 1 3 4 6 7 9' }, '4': { 'load_stem@leaves': '1 2 5 8' }, '5': { 'load_stem@leaves': '3 7' }, '6': { 'load_stem@leaves': '2' } } },
};
// How far each assumption of the forecast moves with each other, from -1 to 1: the same both ways, and 1 with itself.
const FACTORS = TABLES.factor!.rows.map((r) => r[0]);
const CORRELATIONS = [
  [1, -0.42, 0.18, -0.31, -0.12, -0.56],
  [-0.42, 1, -0.24, 0.08, 0.81, 0.22],
  [0.18, -0.24, 1, 0.47, -0.05, -0.19],
  [-0.31, 0.08, 0.47, 1, 0.03, 0.66],
  [-0.12, 0.81, -0.05, 0.03, 1, 0.29],
  [-0.56, 0.22, -0.19, 0.66, 0.29, 1],
];
// Page weight in megabytes, in bins half a megabyte wide: the weight of each. A heavier page loads later, so the two
// binned together lie along a ridge, a second of load time to each megabyte.
const WEIGHT = { width: 0.5, weights: [3, 10, 22, 26, 18, 11, 6, 4] };
/** The ISO week a day falls in, as the engine names a week: "2026-W37". A week is in the year its Thursday is in. */
const isoWeek = (t: number) => { const thu = t + (3 - (new Date(t).getUTCDay() + 6) % 7) * DAY, y = new Date(thu).getUTCFullYear(); return y + '-W' + String(1 + Math.floor((thu - Date.UTC(y, 0, 1)) / (7 * DAY))).padStart(2, '0'); };
const isTime = (d: string) => catalog.dimensions[d]!.type === 'time';
// Bins keep their own order, as days do: load time as the outer dimension of a pair is not ranked.
const isBinned = (d: string) => catalog.dimensions[d]!.type === 'number';
const LIVE = [{ page: '/', present: 3 }, { page: '/pricing', present: 2 }, { page: '/blog/launch-notes', present: 1 }, { page: '/docs/getting-started', present: 1 }];

export type Scenario = 'typical' | 'no-prior' | 'empty';
export const scenarios: Scenario[] = ['typical', 'no-prior', 'empty'];
type M = keyof Counts;
type D = keyof Daily;

/** `total` divided among weights in whole numbers that add up to it: the largest remainders take what rounding down leaves. */
export function apportion(total: number, weights: number[]): number[] {
  const all = weights.reduce((s, w) => s + w, 0), exact = weights.map((w) => Math.abs(total) * w / all), out = exact.map(Math.floor);
  const left = Math.abs(total) - out.reduce((s, n) => s + n, 0);
  exact.map((x, i) => [x - out[i]!, i] as const).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => { out[i]!++; });
  return total < 0 ? out.map((n) => (n ? -n : 0)) : out;
}

/** A bin of a binned dimension, by its place: where it starts and, as a companion, where it ends. */
const binRow = (d: string, i: number): Row => { const w = d === 'load_time' ? LOAD.width : WEIGHT.width; return { [d]: i * w, [d + '@end']: (i + 1) * w }; };
/** The engine's total of each field over some rows: none where no row has a value of it, which is not a total of nothing. */
const sumBy = (rows: Row[], fields: string[]): Row => Object.fromEntries(fields.map((f) => [f, rows.some((r) => r[f] != null) ? rows.reduce((s, r) => s + ((r[f] as number) || 0), 0) : null]));

/* A query with `where`. The fixture counts no events, so it has none to filter, and it answers by the pairs it already
 * makes: a dimension the query is not by is asked for beside the ones it is, the rows that hold are kept, and what is
 * left is added up by what the query is by. So a filter agrees with the query by the same dimension, row for row.
 * ponytail: the fixture makes pairs and no triples, so a dimension filtered past two in all, by and where together, is
 * taken as independent of them: the share its values hold of each metric scales what the pairs give. And counts only,
 * since a rate over some rows is no sum of theirs. An engine with events filters them, and has neither limit. */
function filtered(q: Query, scenario: Scenario): Result {
  const { where = {}, limit, ...rest } = q, by = rest.by || [], beyond = Object.keys(where).filter((d) => by.indexOf(d) < 0);
  const exact = by.concat(beyond).slice(0, 2), scaled = beyond.filter((d) => exact.indexOf(d) < 0);
  const flat = (rest.metrics || []).find((m) => catalog.metrics[m] && !catalog.metrics[m]!.rangeTotal);
  if (flat) throw new Error('The fixture filters what adds up over rows, and "' + flat + '" does not: a rate, a time or a count of now over some rows is no sum of theirs. Query a count with "where", or remove "where".');
  // A filter that holds for nothing is an answer of nothing, as an empty range is.
  const none = (): Result => { const r = runQuery({ ...rest, limit }, 'empty'); return { ...r, meta: { ...r.meta, where } }; };
  if (scenario === 'empty') return none();
  const ask = (dims: string[]): Result => {
    try { return runQuery({ ...rest, by: dims }, scenario); } catch (e) {
      const added = dims.filter((d) => by.indexOf(d) < 0);
      if (!added.length) throw e;
      throw new Error('The fixture cannot filter this query by "' + added.join('" and "') + '": it would answer by ' + dims.join(' and ') + ', and has no such answer (' + (e as Error).message + ') Remove "' + added[added.length - 1] + '" from where.');
    }
  };
  const all = ask(exact), fields = Object.keys(all.totals), m0 = (rest.metrics || [])[0]!, only = (dims: string[]) => Object.fromEntries(Object.entries(where).filter(([d]) => dims.indexOf(d) >= 0));
  let kept = all.rows.filter((r) => holds(r, only(exact)));
  for (const d of scaled) {
    const alone = ask([d]).rows, part = sumBy(alone.filter((r) => holds(r, only([d]))), fields), whole = sumBy(alone, fields);
    kept = kept.map((r) => ({ ...r, ...Object.fromEntries(fields.map((f) => [f, r[f] == null || !whole[f] ? r[f] : Math.round((r[f] as number) * ((part[f] as number) || 0) / (whole[f] as number))])) }));
  }
  if (!kept.length || kept.every((r) => !r[m0])) return none();
  // A note is the query's own: "Today is still in progress" comes with an answer by day that holds today, and with no
  // other. Asking by day beside the query's dimension, to filter by it, brings the note along, and it is left behind.
  const notes = by.indexOf('date.day') >= 0 && kept.some((r) => r.partial) ? all.meta.notes : [];
  const totals = sumBy(kept, fields) as Result['totals'], meta = { ...all.meta, notes, where };
  // One row for each value of a dimension that a kept row has, in the engine's order, holding what the kept rows of it add up to.
  const along = (d: string): Row[] => (all.totalsBy ? all.totalsBy[d]!.filter((o) => kept.some((r) => r[d] === o[d])).map((o) => ({ ...o, ...sumBy(kept.filter((r) => r[d] === o[d]), fields) })) : kept);
  // The filter comes before the ranking and the limit: the first values are the first of what is left.
  const most = (rs: Row[]) => rs.slice().sort((a, b) => ((b[m0] as number) || 0) - ((a[m0] as number) || 0)), categorical = (d: string) => catalog.dimensions[d]!.type === 'categorical';
  const ranks = (d: string) => categorical(d) && OWN_ORDER.indexOf(d) < 0 && ORDERED.indexOf(d) < 0 && !(TABLES[d] && !TABLES[d]!.ranked);
  if (by.length < 2) {
    const rows = by.length ? (ranks(by[0]!) ? most(along(by[0]!)) : along(by[0]!)) : [];
    // A bin's density and the running share up to it are of what the filter left, so they are worked out again from it.
    if (by[0] === 'load_time') {
      const held: Record<string, number> = {};
      rows.forEach((r) => fields.filter((f) => !f.includes('@') && totals[f]).forEach((f) => {
        r[f + '@density'] = Math.round((r[f] as number) / (totals[f] as number) / LOAD.width * 1e4) / 1e4;
        if (f === 'pageviews') r[f + '@cumulative'] = Math.round((held[f] = (held[f] || 0) + (r[f] as number)) / (totals[f] as number) * 1e4) / 1e4;
      }));
    }
    return { rows: by.length && categorical(by[0]!) && limit ? rows.slice(0, limit) : rows, totals, meta };
  }
  const first = (d: string) => { const rs = along(d), names = categorical(d) && limit ? most(rs).slice(0, limit).map((r) => r[d]) : null; return names ? rs.filter((r) => names.indexOf(r[d]) >= 0) : rs; };
  const totalsBy = { [by[0]!]: first(by[0]!), [by[1]!]: first(by[1]!) };
  return { rows: kept.filter((r) => by.every((d) => totalsBy[d]!.some((o) => o[d] === r[d]))), totals, totalsBy, meta };
}

/* Page views by where each came from, a page of this site, another site or a channel, and the page it was of, over 28
 * days: a referrer and its page, as every page view has them. No session is needed, and none joins one pair to the
 * next, so the pairs through a page say where its visitors came from and where they went next, and never who went
 * both ways. The fixture answers them a page at a time, through one (Decided 98). */
const FLOW: [string, string, number][] = [
  ['Search', '/pricing', 420], ['/', '/pricing', 310], ['/blog/launch', '/pricing', 180], ['Direct', '/pricing', 140], ['news.ycombinator.com', '/pricing', 90],
  ['/pricing', '/signup', 260], ['/pricing', '/docs/getting-started', 170], ['/pricing', '/', 80], ['/pricing', '/contact', 40],
  ['Search', '/docs/getting-started', 380], ['/', '/docs/getting-started', 150], ['/docs', '/docs/getting-started', 120],
  ['/docs/getting-started', '/docs/api', 230], ['/docs/getting-started', '/signup', 45],
];
/** A flow through one page: the pairs of came_from and page whose source or target is it, largest first, with each value's
 * total over them, and the page's own total, the page views it had. */
function flowThrough(q: Query, scenario: Scenario): Result {
  const [d, value] = Object.entries(q.through || {})[0] ?? [], by = q.by || [];
  if ([...by].sort().join() !== 'came_from,page' || q.metrics.join() !== 'pageviews' || (d !== 'page' && d !== 'came_from')) throw new Error('The fixture has a flow of "pageviews" by came_from and page, through one page, and nothing else of it. Query it so, with "through".');
  if (q.compare || (q.where && Object.keys(q.where).length) || q.limit) throw new Error('The fixture has a flow through a page with no period before it, no filter and no limit. Remove "compare", "where" and "limit".');
  const meta: Result['meta'] = { range: q.range || '28d', compare: null, notes: [], through: { [d]: value! } };
  const scale = Math.min(28, parseInt(q.range || '') || 28) / 28;
  const rows = scenario === 'empty' ? [] : FLOW.filter(([f, t]) => f === value || t === value).map(([f, t, n]): Row => ({ came_from: f, page: t, pageviews: Math.round(n * scale) })).sort((a, b) => (b.pageviews as number) - (a.pageviews as number));
  if (scenario === 'empty') meta.empty = true;
  const along = (dim: string) => [...new Set(rows.map((r) => r[dim] as string))].map((v): Row => ({ [dim]: v, pageviews: rows.filter((r) => r[dim] === v).reduce((s, r) => s + (r.pageviews as number), 0) })).sort((a, b) => (b.pageviews as number) - (a.pageviews as number));
  return { rows: rows.map((r) => ({ [by[0]!]: r[by[0]!], [by[1]!]: r[by[1]!], pageviews: r.pageviews })), totals: { pageviews: rows.filter((r) => r.page === value).reduce((s, r) => s + (r.pageviews as number), 0) }, totalsBy: { [by[0]!]: along(by[0]!), [by[1]!]: along(by[1]!) }, meta };
}

export function runQuery(q: Query, scenario: Scenario = 'typical'): Result {
  if (q.through || (q.by || []).includes('came_from')) return flowThrough(q, scenario);
  if (q.where && Object.keys(q.where).length) return filtered(q, scenario);
  const metrics = q.metrics || [], dims = q.by || [], by = dims[0] || null;
  metrics.forEach((m) => { if (!catalog.metrics[m]) throw new Error('Unknown metric "' + m + '". The catalog has: ' + Object.keys(catalog.metrics).join(', ') + '.'); });
  dims.forEach((d) => { if (!catalog.dimensions[d]) throw new Error('Unknown dimension "' + d + '". The catalog has: ' + Object.keys(catalog.dimensions).join(', ') + '.'); });
  if (dims.length > 2 || (dims.length === 2 && dims[0] === dims[1])) throw new Error('A query is by one dimension or by two different ones. This one is by: ' + dims.join(', ') + '.');
  const wantPrev = q.compare === 'previous', hasPrev = wantPrev && scenario !== 'no-prior';
  const meta: Result['meta'] = { range: q.range || '28d', compare: q.compare || null, notes: [] };
  const totals: Result['totals'] = {}; let rows: Row[] = [];
  const live = metrics.indexOf('present') >= 0;
  if (metrics.indexOf('page_conversion') >= 0 && dims.length && (dims.length > 1 || by !== 'page')) throw new Error('The fixture has "page_conversion" page by page, and not by anything else. Query it by page alone.');
  const binned = dims.length === 2 && dims.indexOf('load_time') >= 0 && dims.indexOf('page_weight') >= 0, byDevice = dims.length === 2 && dims.indexOf('load_time') >= 0 && dims.indexOf('device') >= 0;
  if (dims.indexOf('load_time') >= 0 && ((dims.length > 1 && !binned && !byDevice) || live || metrics.indexOf('page_conversion') >= 0)) throw new Error('The fixture bins a count by "load_time", alone, with "page_weight" or with "device", and nothing more. Query a count by one of those.');
  if (dims.indexOf('page_weight') >= 0 && (!binned || metrics.some((m) => !(m in DAILY[0]!)))) throw new Error('The fixture bins a count by "page_weight" together with "load_time", and not otherwise. Query a count by both.');
  const paired = [...dims].sort().join() === 'factor,other_factor';
  if ((metrics.indexOf('correlation') >= 0 || dims.indexOf('other_factor') >= 0) && (metrics.length > 1 || metrics[0] !== 'correlation' || !paired)) throw new Error('The fixture has "correlation" between a factor and another, and nothing else of the two. Query it alone, by factor and other_factor.');
  if (metrics.indexOf('response_time') >= 0 && (dims.length > 1 || (by && by !== 'page' && by !== 'date.day'))) throw new Error('The fixture has "response_time" by day or page by page, and not by anything else. Query it by date.day or by page alone.');
  if (live && (metrics.length > 1 || dims.length > 1 || (by && by !== 'page'))) throw new Error('"present" is an instantaneous count. Query it alone, optionally by page.');

  if (scenario === 'empty') {
    metrics.forEach((m) => { totals[m] = 0; if (wantPrev) totals[m + '@previous'] = null; });
    meta.empty = true;
    return dims.length === 2 ? { rows, totals, totalsBy: { [dims[0]!]: [], [dims[1]!]: [] }, meta } : { rows, totals, meta };
  }
  if (live) {
    totals.present = LIVE.reduce((s, d) => s + d.present, 0);
    meta.range = 'now';
    return { rows: by ? LIVE.map((d) => ({ ...d })) : [], totals, meta };
  }
  // A correlation is of a pair and has no total, over the range or by either factor. The pairs come as the query names them.
  if (paired) {
    const none = { correlation: null, ...(wantPrev && { 'correlation@previous': null }) };
    return { rows: FACTORS.flatMap((a, i) => FACTORS.map((b, j): Row => ({ [dims[0]!]: a, [dims[1]!]: b, ...none, correlation: CORRELATIONS[i]![j]! }))), totals: none,
      totalsBy: Object.fromEntries(dims.map((d) => [d, FACTORS.map((f): Row => ({ [d]: f, ...none }))])), meta };
  }
  const sum = (ds: Daily[], m: string) => ds.reduce((s, d) => s + d[m as D], 0);
  // A shorter range is the last days of the same series, and a mix of its own. 28 days is the fixture as it always was.
  // By week the range is its whole weeks, the last of them the one before today's, so no week is ragged or unfinished.
  const weekly = dims.indexOf('date.week') >= 0, asked = Math.min(28, parseInt(q.range || '') || 28), days = weekly ? Math.max(7, asked - asked % 7) : asked, end = weekly ? 55 : 56;
  if (weekly && wantPrev) throw new Error('The fixture has whole weeks with no period before them: its days run out a day short of four more. Remove "compare" from the query, or query by date.day.');
  const mix = seeded(days), vary = () => (days === 28 ? 1 : 0.5 + mix());
  const cur = DAILY.slice(end - days, end), prev = DAILY.slice(end - 2 * days, end - days);
  // A table's counts follow the range. What does not add up over a range does not: a rate, an effect, a place.
  const table = TABLES[by || ''], held = (m: string, n: number | null) => (n == null || !catalog.metrics[m]!.rangeTotal ? n : Math.round(n * days / 28));
  const elsewhere = metrics.find((m) => m !== 'page_conversion' && !(m in DAILY[0]!) && !(table && table.fields.indexOf(m) >= 0));
  if (elsewhere) throw new Error('The fixture has "' + elsewhere + '" by ' + Object.keys(TABLES).filter((d) => TABLES[d]!.fields.indexOf(elsewhere) >= 0).join(' or ') + ' only. Query it by that.');
  if (table && dims.length > 1 && dims[1] !== table.split?.[0]) throw new Error('The fixture has "' + by + '" on its own, and not with a second dimension. Remove "' + dims[1] + '" from by.');
  metrics.forEach((m) => {
    const rate = m === 'page_conversion';
    const [now, before] = table && table.totals[m] ? table.totals[m]!.map((n) => held(m, n)) : rate ? [RATE, RATE - 0.2] : m === 'response_time' ? TIME : [sum(cur, m), sum(prev, m)];
    totals[m] = now ?? null;
    if (wantPrev) totals[m + '@previous'] = hasPrev ? before! : null;
  });
  // Two binned quantities: a row for each pair of bins, with both ends of each, and the count that fell in both. The
  // pairs divide the whole of the total, and a pair nothing fell in is a count of none, not no count.
  // ponytail: no period before, as a pair of any two dimensions has none of its own.
  if (binned) {
    const pairs = LOAD.weights.flatMap((l, i) => WEIGHT.weights.map((w, j) => ({ i, j, w: l * w * Math.exp(-((i / 2 - j) ** 2) / 5) * vary() })));
    const parts = metrics.map((m) => apportion(totals[m]!, pairs.map((p) => p.w)));
    const rows = pairs.map((p, k): Row => ({ ...binRow('load_time', p.i), ...binRow('page_weight', p.j), ...Object.fromEntries(metrics.map((m, n) => [m, parts[n]![k]!])) }));
    const along = (d: string, n: number) => Array.from({ length: n }, (_, b): Row => { const bin = binRow(d, b); return { ...bin, ...sumBy(rows.filter((r) => r[d] === bin[d]), metrics) }; });
    return { rows, totals, totalsBy: { load_time: along('load_time', LOAD.weights.length), page_weight: along('page_weight', WEIGHT.weights.length) }, meta };
  }
  // The engine's straight line through conversion rate against page views, by least squares, at each page's page views:
  // a scatter's trend, which a view draws as a `line` and never works out.
  // ponytail: with a query of those two alone, so that no query a test already holds to the row comes back with more. When a query can ask for a companion, this is asked for.
  function fitted(rows: Row[]): Row[] {
    if (metrics.length !== 2 || metrics.indexOf('pageviews') < 0 || metrics.indexOf('page_conversion') < 0) return rows;
    const xs = rows.map((r) => r.pageviews as number), ys = rows.map((r) => r.page_conversion as number), n = rows.length;
    const mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
    const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    rows.forEach((r, i) => { r['page_conversion@fit'] = Math.round((my + slope * (xs[i]! - mx)) * 1000) / 1000; });
    return rows;
  }
  // One row per value of a dimension, in the dimension's own order, before any sort or limit.
  function rowsBy(dim: string): Row[] {
    // Companions come with a query by one dimension. A running total is the engine's: what the range held before each
    // day, and what it holds after it.
    let run = 0;
    if (dim === 'date.day') return cur.map((d, i) => {
      const r: Row = { 'date.day': d.iso, partial: d.partial };
      metrics.forEach((m) => {
        r[m] = d[m as D]; if (wantPrev) r[m + '@previous'] = hasPrev ? prev[i]![m as D] : null;
        if (dims.length > 1) return;
        if (m === 'response_time') Object.assign(r, d.times);
        if (m === 'net_subscribers') { r[m + '@before'] = run; run += d.net_subscribers; r[m + '@running'] = run; }
      });
      return r;
    });
    if (dim === 'date.week') return Array.from({ length: days / 7 }, (_, w) => {
      const ds = cur.slice(w * 7, w * 7 + 7), r: Row = { 'date.week': isoWeek(Date.parse(ds[0]!.iso)) };
      metrics.forEach((m) => { r[m] = sum(ds, m); });
      return r;
    });
    if (table) {
      const missing = metrics.find((m) => table.fields.indexOf(m) < 0);
      if (missing) throw new Error('The fixture has "' + dim + '" with ' + table.fields.join(', ') + ', and not "' + missing + '". Query one of those.');
      return table.rows.map(([name, ...cells]) => {
        const r: Row = { [dim]: name, ...(dims[1] && { [dims[1]]: table.split![1][name]! }) };
        metrics.forEach((m) => { const [now, before] = cells[table.fields.indexOf(m)]!; r[m] = held(m, now); if (wantPrev) r[m + '@previous'] = hasPrev ? held(m, before) : null; });
        return Object.assign(r, table.also?.[name]);
      });
    }
    const perPage = metrics.find((m) => m !== 'page_conversion' && m !== 'response_time' && !(m in PAGES[0]!));
    if (dim === 'page' && perPage) throw new Error('The fixture has "' + perPage + '" by day, channel or device, and not page by page. Query it by one of those.');
    if (dim === 'page') return fitted(PAGES.map((p) => {
      const r: Row = { page: p.page };
      metrics.forEach((m) => {
        if (m === 'page_conversion') { r[m] = Math.round(RATES[p.page]! * vary() * 10) / 10; if (wantPrev) r[m + '@previous'] = null; return; }
        if (m === 'response_time') { TIME_FIELDS.forEach((f, j) => { r[m + f] = TIMES[p.page]![j]!; }); if (wantPrev) r[m + '@previous'] = null; return; }
        r[m] = Math.round(p[m as M] * days / 28 * vary()); if (wantPrev) r[m + '@previous'] = hasPrev && p.prev ? p.prev[m as M] : null;
      });
      return r;
    }));
    // Bins are the engine's: each row says where its bin starts and ends, and the bins divide the whole of the total.
    // Density comes with them as a companion: the share of the total in each unit of the dimension.
    // So does the share of the total that the bins up to the end of each one hold, which rises to the whole: an ECDF's steps.
    // ponytail: of page views alone, since the catalog has a unit for that companion alone. When a query can ask for a companion, this is asked for.
    if (dim === 'load_time') {
      const weights = LOAD.weights.map((w) => w * vary()), parts = metrics.map((m) => apportion(totals[m]!, weights));
      const before = metrics.map((m) => (hasPrev ? apportion(totals[m + '@previous']!, LOAD.weights) : null));
      const held = metrics.map(() => 0);
      return weights.map((_, i) => {
        const r: Row = binRow('load_time', i);
        metrics.forEach((m, j) => {
          r[m] = parts[j]![i]!; if (wantPrev) r[m + '@previous'] = before[j] ? before[j]![i]! : null;
          // A density and a running share are of the whole, so they come with a query by load time alone, and not with a pair.
          if (dims.length > 1) return;
          r[m + '@density'] = Math.round(parts[j]![i]! / (totals[m] || 1) / LOAD.width * 1e4) / 1e4;
          if (m === 'pageviews') r[m + '@cumulative'] = Math.round((held[j]! += parts[j]![i]!) / (totals[m] || 1) * 1e4) / 1e4;
        });
        return r;
      });
    }
    // The mix moves with the range and still adds up to the engine's total: its values divide the whole of it.
    const values = MIX[dim]!, mixes = values.map((c) => metrics.map(() => c[1] * vary())), whole = metrics.map((_, j) => mixes.reduce((s, w) => s + w[j]!, 0));
    return values.map((c, i) => {
      const r: Row = { [dim]: c[0] };
      metrics.forEach((m, j) => { r[m] = Math.round(totals[m]! * mixes[i]![j]! / whole[j]!); if (wantPrev) r[m + '@previous'] = hasPrev ? Math.round(totals[m + '@previous']! * c[2]) : null; });
      return r;
    });
  }
  if (dims.indexOf('date.day') >= 0) meta.notes.push(inProgressNote('day'));
  const m0 = metrics[0]!;
  // A categorical dimension is ranked by the first metric, and `limit` keeps its first values. Days and bins keep their own order.
  const top = (rs: Row[]) => { const ranked = rs.slice().sort((a, b) => (b[m0] as number) - (a[m0] as number)); return q.limit ? ranked.slice(0, q.limit) : ranked; };
  // A page's rank by page views is the engine's too, counted before any limit.
  // ponytail: it comes only with a query that compares. A query has no way to ask for a companion, and the first six
  // samples must come back as they were. When the contract can ask, this is asked for.
  const ranked = (rs: Row[]) => { if (by === 'page' && wantPrev && m0 === 'pageviews') rs.forEach((r, i) => { r['pageviews@rank'] = i + 1; }); return rs; };
  if (table && !table.ranked) {
    const kept = rowsBy(by!).slice(0, q.limit || undefined), split = dims[1];
    // Asked by its second dimension too, a row is still one value of the first: each falls under one value of the second, which has no total of these.
    return split ? { rows: kept, totals, totalsBy: { [by!]: kept, [split]: [...new Set(kept.map((r) => r[split]))].map((v) => ({ [split]: v, ...Object.fromEntries(metrics.map((m) => [m, null])) })) }, meta } : { rows: kept, totals, meta };
  }
  // A dimension in an order of its own keeps it, as days and bins do.
  if (dims.length < 2) return { rows: !by ? rows : catalog.dimensions[by]!.type !== 'categorical' ? rowsBy(by) : OWN_ORDER.indexOf(by) >= 0 || ORDERED.indexOf(by) >= 0 ? rowsBy(by).slice(0, q.limit || undefined) : ranked(top(rowsBy(by))), totals, meta };

  // Two dimensions: one row per pair. Each value of the outer one is divided among the inner one's, unevenly from one
  // to the next, so every pair adds up to the outer row it came from. Time, when it is there, is the outer one, and so are bins.
  // ponytail: a total by the inner dimension is the sum of its pairs, and is not held to what a query by it alone returns.
  const [outer, inner] = isTime(dims[1]!) || isBinned(dims[1]!) ? [dims[1]!, dims[0]!] : [dims[0]!, dims[1]!];
  if (dims.indexOf('section') >= 0 && dims.indexOf('page') >= 0 && outer !== 'section') throw new Error('The fixture has pages inside sections. Query by section and then page: ["section", "page"].');
  const fields = metrics.flatMap((m) => (wantPrev ? [m, m + '@previous'] : [m]));
  // A section's own pages, where the two are a hierarchy. Otherwise every value of the inner dimension, under every outer one.
  const nested = outer === 'section' && inner === 'page', all: [string, number][] = nested ? Object.values(SECTION_PAGES).flat() : inner === 'page' ? PAGES.map((p) => [p.page, p.visitors]) : MIX[inner]!.map((c) => [c[0], c[1]]);
  const uneven = seeded(days + 97), outerRows = rowsBy(outer);
  const pairs = outerRows.flatMap((o) => {
    const values = nested ? SECTION_PAGES[o.section as string]! : all;
    const tilt = TILT[inner]?.[o[outer] as string], weights = values.map(([, w], j) => (tilt ? tilt[j]! : w) * (0.8 + 0.4 * uneven()));
    const parts = fields.map((f) => (o[f] == null ? null : apportion(o[f] as number, weights)));
    return values.map(([name], j): Row => ({ ...o, [inner]: name, ...Object.fromEntries(fields.map((f, i) => [f, parts[i] ? parts[i]![j]! : null])) }));
  });
  // Where the collector was down there is no count, which is not a count of none: Wednesdays from 3am to 5am.
  pairs.forEach((p) => { if (p.weekday === 'Wed' && ['3am', '4am', '5am'].indexOf(p.hour as string) >= 0) fields.forEach((f) => { p[f] = null; }); });
  // Through time a pair has a running total too: what its value of the inner dimension has held since the range began.
  // ponytail: of sign-ups alone, as a page's rank comes only with one query. When a query can ask for a companion, this is asked for.
  if (isTime(outer) && metrics.indexOf('signups') >= 0) { const run: Record<string, number> = {}; pairs.forEach((p) => { const k = p[inner] as string; p['signups@running'] = run[k] = (run[k] || 0) + (p.signups as number); }); }
  // By week a pair has its place among its week's values too, by visitors: 1 for the most, counted before any limit.
  // ponytail: by week alone, so that no query a test already holds to the row comes back with more. Asked for, when a query can ask.
  if (outer === 'date.week' && metrics.indexOf('visitors') >= 0) pairs.forEach((p) => { p['visitors@rank'] = 1 + pairs.filter((o) => o[outer] === p[outer] && (o.visitors as number) > (p.visitors as number)).length; });
  const innerRows = all.map(([name]): Row => ({ [inner]: name, ...sumBy(pairs.filter((p) => p[inner] === name), fields) }));
  // `limit` keeps the first values of each categorical dimension. A total still covers what the limit left out of the other.
  const kept = (rs: Row[], dim: string) => { const names = isTime(dim) || isBinned(dim) ? null : top(rs).map((r) => r[dim]); return names ? rs.filter((r) => names.indexOf(r[dim]) >= 0) : rs; };
  const totalsBy = { [outer]: kept(outerRows, outer), [inner]: kept(innerRows, inner) };
  const order = isTime(outer) || isBinned(outer) || ORDERED.indexOf(outer) >= 0 ? outerRows : top(outerRows), within = totalsBy[inner]!.map((r) => r[inner]);
  rows = order.flatMap((o) => pairs.filter((p) => p[outer] === o[outer] && within.indexOf(p[inner]) >= 0));
  return { rows, totals, totalsBy, meta };
}

export const samples: Record<string, { label: string; spec: Spec }> = {
  trend:  { label: 'Visitors over time', spec: { spec: 'view/0', title: 'Visitors',    use: 'line',      query: { metrics: ['visitors'],  by: ['date.day'], range: '28d', compare: 'previous' } } },
  pages:  { label: 'Top pages',          spec: { spec: 'view/0', title: 'Top pages',   use: 'bar-list',  query: { metrics: ['pageviews'], by: ['page'],     range: '28d', limit: 8 } } },
  mix:    { label: 'Channel mix',        spec: { spec: 'view/0', title: 'Channels',    use: 'share-bar', query: { metrics: ['visitors'],  by: ['channel'],  range: '28d' } } },
  total:  { label: 'Page views total',   spec: { spec: 'view/0', title: 'Page views',  query: { metrics: ['pageviews'], range: '28d', compare: 'previous' } } },
  live:   { label: 'Present now',        spec: { spec: 'view/0', title: 'Present now', use: 'bar-list',  query: { metrics: ['present'], by: ['page'] } } },
  layers: { label: 'Written as layers: bars and a target', spec: { spec: 'view/0', title: 'Daily page views', query: { metrics: ['pageviews'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'bar', encode: { x: 'date.day', y: 'pageviews' } }, { mark: 'rule', encode: { y: 1000 }, label: 'Target 1,000', role: 'reference' }] } },
};

/* Boards: views and the part of the query they share (reference, Decided 49). Apart from every list of samples, since
 * a board is no view: core's boardViews() gives its views, and a surface runs and draws each. */
export const boardSamples: Record<string, { label: string; board: Board }> = {
  traffic: { label: 'Traffic: a number, a trend and three lists that filter one another', board: { spec: 'board/0', title: 'Traffic', query: { range: '28d', compare: 'previous' }, views: [
    { spec: 'view/0', title: 'Visitors', query: { metrics: ['visitors'] } },
    { spec: 'view/0', title: 'Visitors by day', use: 'line', query: { metrics: ['visitors'], by: ['date.day'] } },
    { spec: 'view/0', title: 'Channels', use: 'bar-list', query: { metrics: ['visitors'], by: ['channel'] } },
    { spec: 'view/0', title: 'Devices', use: 'bar-list', query: { metrics: ['visitors'], by: ['device'] } },
    { spec: 'view/0', title: 'Top pages', use: 'bar-list', query: { metrics: ['visitors'], by: ['page'], limit: 5 } },
  ] } },
};

/* Samples beyond the first six (docs/archive/chart-coverage-plan.md). test/core.test.ts holds `samples` by name and never
 * meets these. They have a sweep and golden scenes of their own, in test/coverage.test.ts. */
/** Specs with a `facet`: each is a view for every value of a dimension (core's `facets`), on the same scales. They are
 * apart from `moreSamples` because a facet has no one plan, and what sweeps the samples asks each for its plan. */
export const facetSamples: Record<string, { label: string; spec: Spec }> = {
  multiples: { label: 'Small multiples: visitors by day, a view for each channel', spec: { spec: 'view/0', title: 'Visitors by channel', use: 'line', facet: 'channel', query: { metrics: ['visitors'], by: ['date.day', 'channel'], range: '28d', compare: 'previous' } } },
  lists:     { label: 'A list for each device: top pages by visitors', spec: { spec: 'view/0', title: 'Top pages by device', use: 'bar-list', facet: 'device', query: { metrics: ['visitors'], by: ['page', 'device'], range: '28d', limit: 5 } } },
  panel:     { label: 'An instrument panel: a number for each channel', spec: { spec: 'view/0', title: 'Visitors by channel', facet: 'channel', query: { metrics: ['visitors'], by: ['channel'], range: '28d', compare: 'previous' } } },
  roses:     { label: 'A rose for each device: visitors by channel', spec: { spec: 'view/0', title: 'Channels by device', layers: [{ mark: 'arc', encode: { angle: 'channel', radius: 'visitors' } }], facet: 'device', query: { metrics: ['visitors'], by: ['channel', 'device'], range: '28d' } } },
};

export const moreSamples: Record<string, { label: string; spec: Spec }> = {
  series: { label: 'Three series: visitors by device', spec: { spec: 'view/0', title: 'Visitors by device', query: { metrics: ['visitors'], by: ['date.day', 'device'], range: '28d' },
            layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors', color: 'device' } }] } },
  stacked: { label: 'Stacked bars: visitors by day and device', spec: { spec: 'view/0', title: 'Visitors by device', use: 'stacked-bar', query: { metrics: ['visitors'], by: ['date.day', 'device'], range: '28d' } } },
  grouped: { label: 'Grouped bars: channels by device', spec: { spec: 'view/0', title: 'Channels by device', use: 'grouped-bar', query: { metrics: ['visitors'], by: ['channel', 'device'], range: '28d' } } },
  diverging: { label: 'Diverging bars: net subscribers by day', spec: { spec: 'view/0', title: 'Net subscribers', query: { metrics: ['net_subscribers'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'bar', encode: { x: 'date.day', y: 'net_subscribers' } }] } },
  dual:    { label: 'Two units: visitors and revenue by day', spec: { spec: 'view/0', title: 'Visitors and revenue', query: { metrics: ['visitors', 'revenue'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'bar', encode: { x: 'date.day', y: 'visitors' } }, { mark: 'line', encode: { x: 'date.day', y: 'revenue' }, paint: 'series.2' }] } },
  heatmap: { label: 'Heatmap: visitors by weekday and hour', spec: { spec: 'view/0', title: 'Visitors by weekday and hour', use: 'heatmap', query: { metrics: ['visitors'], by: ['weekday', 'hour'], range: '28d' } } },
  area:    { label: 'Stacked areas: page views by day and channel', spec: { spec: 'view/0', title: 'Page views by channel', use: 'stacked-area', query: { metrics: ['pageviews'], by: ['date.day', 'channel'], range: '28d' } } },
  donut:   { label: 'A donut: device share', spec: { spec: 'view/0', title: 'Devices', use: 'donut', query: { metrics: ['visitors'], by: ['device'], range: '28d' } } },
  pie:     { label: 'A pie: channel mix', spec: { spec: 'view/0', title: 'Channels', use: 'pie', query: { metrics: ['visitors'], by: ['channel'], range: '28d' } } },
  half:    { label: 'A half circle: page views by device', spec: { spec: 'view/0', title: 'Page views by device', use: 'pie-semi-circle', query: { metrics: ['pageviews'], by: ['device'], range: '28d' } } },
  gauge:   { label: 'A gauge: sign-ups against a target', spec: { spec: 'view/0', title: 'Sign-ups', use: 'gauge', query: { metrics: ['signups'], range: '28d' } } },
  scatter: { label: 'Scatter: traffic against conversion rate by page', spec: { spec: 'view/0', title: 'Traffic against conversion', query: { metrics: ['visitors', 'page_conversion'], by: ['page'], range: '28d' },
            layers: [{ mark: 'dot', encode: { x: 'visitors', y: 'page_conversion' } }, { mark: 'text', encode: { x: 'visitors', y: 'page_conversion', text: 'page' } }] } },
  bubble:  { label: 'Bubbles: traffic against conversion rate, sized by page views', spec: { spec: 'view/0', title: 'Traffic, conversion and page views', query: { metrics: ['visitors', 'page_conversion', 'pageviews'], by: ['page'], range: '28d' },
            layers: [{ mark: 'dot', encode: { x: 'visitors', y: 'page_conversion', size: 'pageviews' } }] } },
  quadrant: { label: 'Quadrants: traffic against conversion rate, with a rule on each axis', spec: { spec: 'view/0', title: 'Where to look', query: { metrics: ['visitors', 'page_conversion'], by: ['page'], range: '28d' },
            layers: [{ mark: 'rule', encode: { x: 1000 }, label: '1,000 visitors', role: 'reference' }, { mark: 'rule', encode: { y: 3 }, label: 'Converts at 3', role: 'reference' },
                     { mark: 'dot', encode: { x: 'visitors', y: 'page_conversion' } }, { mark: 'text', encode: { x: 'visitors', y: 'page_conversion', text: 'page' } }] } },
  histogram: { label: 'Histogram: page views by load time', spec: { spec: 'view/0', title: 'Load time', query: { metrics: ['pageviews'], by: ['load_time'], range: '28d' },
            layers: [{ mark: 'bar', encode: { x: 'load_time', y: 'pageviews' } }] } },
  density: { label: 'Density: page views along load time', spec: { spec: 'view/0', title: 'Load time, as a density', query: { metrics: ['pageviews'], by: ['load_time'], range: '28d' },
            layers: [{ mark: 'area', encode: { x: 'load_time', y: 'pageviews@density' }, role: 'context' }, { mark: 'line', encode: { x: 'load_time', y: 'pageviews@density' } }] } },
  league:  { label: 'League table: pages, with their change', spec: { spec: 'view/0', title: 'Top pages', query: { metrics: ['pageviews'], by: ['page'], range: '28d', compare: 'previous', limit: 8 },
            layers: [{ mark: 'text', encode: { y: 'page', text: 'pageviews@rank' }, role: 'context' }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, series: 'delta', align: 'end' }] } },
  conversions: { label: 'Columns: count, rate and value by event', spec: { spec: 'view/0', title: 'Conversions', query: { metrics: ['conversions', 'conversion_rate', 'conversion_value'], by: ['event'], range: '28d' },
            layers: [{ mark: 'bar', encode: { y: 'event', x: 'conversions' } }, { mark: 'text', encode: { y: 'event', text: 'event' } }, { mark: 'text', encode: { y: 'event', text: 'conversions' }, align: 'end' },
                     { mark: 'text', encode: { y: 'event', text: 'conversion_rate' }, align: 'end' }, { mark: 'text', encode: { y: 'event', text: 'conversion_value' }, align: 'end' }] } },
  funnel:  { label: 'Funnel: visitors by step, with the rate', spec: { spec: 'view/0', title: 'Checkout funnel', use: 'funnel', query: { metrics: ['visitors', 'conversion_rate'], by: ['step'], range: '28d' } } },
  // Ranges and ticks (step 3). They are swept, and have their golden scenes, in test/ranges.test.ts.
  box:     { label: 'Box plot: response time by page', spec: { spec: 'view/0', title: 'Response time by page', layers: [{ mark: 'rule', encode: { x: 'page', y: 'response_time@min', y2: 'response_time@max' }, role: 'context' }, { mark: 'bar', encode: { x: 'page', y: 'response_time@p25', y2: 'response_time@p75' }, role: 'context' }, { mark: 'tick', encode: { x: 'page', y: 'response_time@p50' } }], query: { metrics: ['response_time'], by: ['page'], range: '28d', limit: 8 } } },
  errors:  { label: 'Error bars: response time by page, and the interval its mean is known to', spec: { spec: 'view/0', title: 'Mean response time', layers: [{ mark: 'bar', encode: { x: 'page', y: 'response_time' } }, { mark: 'rule', encode: { x: 'page', y: 'response_time@lower', y2: 'response_time@upper' }, role: 'context' }], query: { metrics: ['response_time'], by: ['page'], range: '28d', limit: 8 } } },
  waterfall: { label: 'Waterfall: net subscribers, day on day', spec: { spec: 'view/0', title: 'Net subscribers, running', layers: [{ mark: 'bar', encode: { x: 'date.day', y: 'net_subscribers@before', y2: 'net_subscribers@running' }, paint: 'direction' }], query: { metrics: ['net_subscribers'], by: ['date.day'], range: '28d' } } },
  candlestick: { label: 'Candlestick: response time by day', spec: { spec: 'view/0', title: 'Response time by day', layers: [{ mark: 'rule', encode: { x: 'date.day', y: 'response_time@min', y2: 'response_time@max' }, role: 'context' }, { mark: 'bar', encode: { x: 'date.day', y: 'response_time@open', y2: 'response_time@close' }, paint: 'direction' }], query: { metrics: ['response_time'], by: ['date.day'], range: '28d' } } },
  // Its least and its most are read out and not drawn (`readout`): the one sample that names a field for the readout alone.
  fan:     { label: 'Fan: response time by day, in the interval it is known to', spec: { spec: 'view/0', title: 'Response time', readout: ['response_time@min', 'response_time@max'], layers: [{ mark: 'area', encode: { x: 'date.day', y: 'response_time@lower', y2: 'response_time@upper' }, role: 'context' }, { mark: 'line', encode: { x: 'date.day', y: 'response_time' } }], query: { metrics: ['response_time'], by: ['date.day'], range: '28d' } } },
  dumbbell: { label: 'Dumbbell: page views by page, this period against the one before', spec: { spec: 'view/0', title: 'Page views, then and now', layers: [{ mark: 'rule', encode: { y: 'page', x: 'pageviews@previous', x2: 'pageviews' }, role: 'context' }, { mark: 'dot', encode: { y: 'page', x: 'pageviews' }, series: 'previous', role: 'comparison' }, { mark: 'dot', encode: { y: 'page', x: 'pageviews' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }], query: { metrics: ['pageviews'], by: ['page'], range: '28d', compare: 'previous', limit: 8 } } },
  // The same pages as a ranked list of bars, with the period before as a line down the rows: the plot's `line`, drawn in a list on its side.
  profile: { label: 'Bar list with a line down it: page views by page, and the period before as the line', spec: { spec: 'view/0', title: 'Page views, and the period before', query: { metrics: ['pageviews'], by: ['page'], range: '28d', compare: 'previous', limit: 8 },
            layers: [{ mark: 'bar', encode: { y: 'page', x: 'pageviews' } }, { mark: 'line', encode: { y: 'page', x: 'pageviews' }, series: 'previous' }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }] } },
  bullet:  { label: 'Bullet: sign-ups by device, against the target', spec: { spec: 'view/0', title: 'Sign-ups against target', layers: [{ mark: 'bar', encode: { y: 'device' }, role: 'context' }, { mark: 'bar', encode: { y: 'device', x: 'signups' } }, { mark: 'tick', encode: { y: 'device', x: 'signups' }, role: 'reference' }, { mark: 'text', encode: { y: 'device', text: 'device' } }, { mark: 'text', encode: { y: 'device', text: 'signups' }, align: 'end' }], query: { metrics: ['signups'], by: ['device'], range: '28d' } } },
  map:     { label: 'A map: visitors by country', spec: { spec: 'view/0', title: 'Visitors by country', use: 'choropleth', query: { metrics: ['visitors'], by: ['country'], range: '28d' } } },
  // The same map with each country's visitors said on it: the plot's `text`, drawn over a custom mark at the places it offers. Where two would meet, the one that says less goes.
  labelled: { label: 'Map with its values on it: visitors by country, said on each', spec: { spec: 'view/0', title: 'Visitors by country', query: { metrics: ['visitors'], by: ['country'], range: '28d' },
            layers: [{ mark: 'geo', encode: { x: 'country', color: 'visitors' } }, { mark: 'text', encode: { x: 'country', text: 'visitors' } }] } },
  symbols: { label: 'Symbols on a map: page views by country', spec: { spec: 'view/0', title: 'Page views by country', layers: [{ mark: 'geo', encode: { x: 'country', size: 'pageviews' } }], query: { metrics: ['pageviews'], by: ['country'], range: '28d' } } },
  // A split that spends no colour (docs/archive/uncommon-coverage-plan.md, step 1): a line for each country, all in one paint.
  spaghetti: { label: 'Spaghetti: visitors by day, a line for each of fifteen countries', spec: { spec: 'view/0', title: 'Visitors by country, day by day', layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors', detail: 'country' } }], query: { metrics: ['visitors'], by: ['date.day', 'country'], range: '28d' } } },
  tiles:   { label: 'A tile grid map: visitors by country, each an equal square', spec: { spec: 'view/0', title: 'Visitors by country', layers: [{ mark: 'geo-tiles', encode: { x: 'country', color: 'visitors' } }], query: { metrics: ['visitors'], by: ['country'], range: '28d' } } },
  hexes:   { label: 'A hex tile map: visitors by country, each an equal hexagon', spec: { spec: 'view/0', title: 'Visitors by country', layers: [{ mark: 'geo-hexes', encode: { x: 'country', color: 'visitors' } }], query: { metrics: ['visitors'], by: ['country'], range: '28d' } } },
  // An arc that reads data on angle and radius (docs/archive/uncommon-coverage-plan.md, step 2). Swept, with golden scenes, in test/arc-data.test.ts.
  rose:    { label: 'A rose: visitors by hour of the day', spec: { spec: 'view/0', title: 'Visitors by hour', layers: [{ mark: 'arc', encode: { angle: 'hour', radius: 'visitors' } }], query: { metrics: ['visitors'], by: ['hour'], range: '28d' } } },
  // The plot's marks about a centre: a line round the circle from each day's place to the next, the fill in from it, a dot at each, and the period before as a second line.
  tinted:  { label: 'Bars painted by a second metric: visitors by page, and how each converts', spec: { spec: 'view/0', title: 'Visitors, and how they convert', query: { metrics: ['visitors', 'page_conversion'], by: ['page'], range: '28d', limit: 8 },
    layers: [{ mark: 'bar', encode: { x: 'page', y: 'visitors', color: 'page_conversion' } }] } },
  filtered: { label: 'A filter: visitors by day, from one channel alone', spec: { spec: 'view/0', title: 'Visitors from search', use: 'line', query: { metrics: ['visitors'], by: ['date.day'], range: '28d', compare: 'previous', where: { channel: 'Search' } } } },
  launch:  { label: 'A day marked on a trend: visitors by day, and the day of a launch', spec: { spec: 'view/0', title: 'Visitors, and the launch', query: { metrics: ['visitors'], by: ['date.day'], range: '28d', compare: 'previous' },
    layers: [{ mark: 'area', encode: { x: 'date.day', y: 'visitors' }, role: 'context' }, { mark: 'line', encode: { x: 'date.day', y: 'visitors' } }, { mark: 'line', encode: { x: 'date.day', y: 'visitors' }, series: 'previous' }, { mark: 'rule', at: '2026-09-21', label: 'Launch' }] } },
  // A point annotation (reference, section 6, "A dot at a value"): the dot of one day on its line, and what that day was.
  noted:   { label: 'A point annotated on a trend: visitors by day, and the day a newsletter went out', spec: { spec: 'view/0', title: 'Visitors, and the newsletter', query: { metrics: ['visitors'], by: ['date.day'], range: '28d' },
    layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors' } }, { mark: 'dot', encode: { x: 'date.day', y: 'visitors' }, at: '2026-09-16', label: 'Newsletter' }] } },
  // What a note does where it has no room (reference, section 6, "A dot at a value"): a long one at the first day and one at the last, each cut and kept inside the plot, and two on neighbouring days, where the one written first is kept.
  notes:   { label: 'Notes with little room: long ones at the first and last days, and two on neighbouring days', spec: { spec: 'view/0', title: 'Visitors, and what happened', query: { metrics: ['visitors'], by: ['date.day'], range: '28d' },
    layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors' } }, { mark: 'dot', encode: { x: 'date.day', y: 'visitors' }, at: '2026-09-08', label: 'Launch of the new pricing page and plans' },
      { mark: 'dot', encode: { x: 'date.day', y: 'visitors' }, at: '2026-09-20', label: 'Newsletter' }, { mark: 'dot', encode: { x: 'date.day', y: 'visitors' }, at: '2026-09-21', label: 'Follow-up email' },
      { mark: 'dot', encode: { x: 'date.day', y: 'visitors' }, at: '2026-10-04', label: 'Outage on the checkout page' }] } },
  radar:   { label: 'Radar: visitors by day of the week, this period and the one before', spec: { spec: 'view/0', title: 'Visitors by weekday', query: { metrics: ['visitors'], by: ['weekday'], range: '28d', compare: 'previous' },
            layers: [{ mark: 'area', encode: { angle: 'weekday', radius: 'visitors' }, role: 'context' }, { mark: 'line', encode: { angle: 'weekday', radius: 'visitors' }, series: 'previous' },
              { mark: 'line', encode: { angle: 'weekday', radius: 'visitors' } }, { mark: 'dot', encode: { angle: 'weekday', radius: 'visitors' } }] } },
  rings:   { label: 'Radial bars: visitors by channel', spec: { spec: 'view/0', title: 'Visitors by channel', layers: [{ mark: 'arc', encode: { radius: 'channel', color: 'channel' }, role: 'context' }, { mark: 'arc', encode: { angle: 'visitors', radius: 'channel', color: 'channel' } }], query: { metrics: ['visitors'], by: ['channel'], range: '28d' } } },
  sunburst: { label: 'A sunburst: visitors by device, then by channel', spec: { spec: 'view/0', title: 'Visitors by device and channel', layers: [{ mark: 'arc', encode: { angle: 'visitors', color: 'device', detail: 'channel' } }], query: { metrics: ['visitors'], by: ['device', 'channel'], range: '28d' } } },
  // The `partition` mark (docs/archive/uncommon-coverage-plan.md, step 9). They are swept, and have their golden scenes, in test/partition.test.ts.
  treemap: { label: 'A treemap: page views by section, and by page in each', spec: { spec: 'view/0', title: 'Page views by section and page', use: 'treemap', query: { metrics: ['pageviews'], by: ['section', 'page'], range: '28d' } } },
  treemap1: { label: 'A treemap of one level: visitors by channel', spec: { spec: 'view/0', title: 'Visitors by channel', query: { metrics: ['visitors'], by: ['channel'], range: '28d' },
            layers: [{ mark: 'partition', encode: { x: 'channel', size: 'visitors' } }] } },
  // The `unit` mark, a sample for each of its forms (docs/archive/uncommon-coverage-plan.md, step 6). They are swept, and have
  // their golden scenes, in test/unit.test.ts.
  waffle:  { label: 'Waffle: device share, a hundred cells', spec: { spec: 'view/0', title: 'Devices, cell by cell', layers: [{ mark: 'unit', encode: { x: 'visitors', color: 'device' } }], query: { metrics: ['visitors'], by: ['device'], range: '28d' } } },
  units:   { label: 'Unit chart: visitors by weekday, counted', spec: { spec: 'view/0', title: 'Visitors by weekday', layers: [{ mark: 'unit', encode: { x: 'weekday', y: 'visitors' } }], query: { metrics: ['visitors'], by: ['weekday'], range: '28d' } } },
  wilkinson: { label: 'Wilkinson dot plot: page views by load time, a dot for so many', spec: { spec: 'view/0', title: 'Load time, in dots', query: { metrics: ['pageviews'], by: ['load_time'], range: '28d' },
            layers: [{ mark: 'unit', encode: { x: 'load_time', y: 'pageviews' } }] } },
  isotype: { label: 'Isotype: visitors by channel, a run of glyphs each', spec: { spec: 'view/0', title: 'Visitors by channel', layers: [{ mark: 'unit', encode: { y: 'channel', x: 'visitors' } }, { mark: 'text', encode: { y: 'channel', text: 'channel' } }, { mark: 'text', encode: { y: 'channel', text: 'visitors' }, align: 'end' }], query: { metrics: ['visitors'], by: ['channel'], range: '28d' } } },
  parliament: { label: 'Parliament: visitors by channel, as seats', spec: { spec: 'view/0', title: 'Channels, seat by seat', layers: [{ mark: 'unit', encode: { angle: 'visitors', color: 'channel' }, sweep: 'half' }], query: { metrics: ['visitors'], by: ['channel'], range: '28d' } } },
  icons:   { label: 'Icon array: sign-ups against their range', spec: { spec: 'view/0', title: 'Sign-ups, of 500', layers: [{ mark: 'unit', encode: { x: 'signups' } }], query: { metrics: ['signups'], range: '28d' } } },
  unmapped: { label: 'A map with rows it has no shape for: visitors by every country seen', spec: { spec: 'view/0', title: 'Visitors by country, all of them', query: { metrics: ['visitors'], by: ['visitor_country'], range: '28d' },
            layers: [{ mark: 'geo', encode: { x: 'visitor_country', color: 'visitors' } }] } },
  // The Uncommon types that today's marks already say (docs/archive/uncommon-coverage-plan.md, step 0, and what it found in section 7).
  // `dumbbell`, `bullet` and `fan` above are three of them. Each is swept, and has its golden scenes, with the samples of its layout, and what each one is is in test/uncommon.test.ts.
  cleveland: { label: 'Cleveland dot plot: page views by page, ranked, so an ordered dot plot too', spec: { spec: 'view/0', title: 'Page views by page', layers: [{ mark: 'dot', encode: { y: 'page', x: 'pageviews' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }], query: { metrics: ['pageviews'], by: ['page'], range: '28d', limit: 8 } } },
  lollipop: { label: 'Lollipop: visitors by channel, a stem from zero to each dot', spec: { spec: 'view/0', title: 'Visitors by channel', layers: [{ mark: 'rule', encode: { y: 'channel', x: 'visitors' }, role: 'context' }, { mark: 'dot', encode: { y: 'channel', x: 'visitors' } }, { mark: 'text', encode: { y: 'channel', text: 'channel' } }, { mark: 'text', encode: { y: 'channel', text: 'visitors' }, align: 'end' }], query: { metrics: ['visitors'], by: ['channel'], range: '28d' } } },
  // Each bar states its paint: one with two ends is painted by which way it goes, and both of these go to zero.
  tornado: { label: 'Tornado: what each assumption could lose or gain of revenue, widest first', spec: { spec: 'view/0', title: 'What moves revenue', query: { metrics: ['revenue_effect'], by: ['factor'], range: '28d' },
            layers: [{ mark: 'bar', encode: { y: 'factor', x: 0, x2: 'revenue_effect@low' }, paint: 'direction' }, { mark: 'bar', encode: { y: 'factor', x: 0, x2: 'revenue_effect@high' }, paint: 'direction' }, { mark: 'text', encode: { y: 'factor', text: 'factor' } }] } },
  pareto:  { label: 'Pareto: errors by cause, and the share the causes so far hold', spec: { spec: 'view/0', title: 'Errors by cause', query: { metrics: ['errors', 'errors_share'], by: ['cause'], range: '28d' },
            layers: [{ mark: 'bar', encode: { x: 'cause', y: 'errors' } }, { mark: 'line', encode: { x: 'cause', y: 'errors_share' }, paint: 'series.2' }] } },
  // A sparkline is not a spec's to ask for: it is what a line is where there is no room for its axes.
  sparkline: { label: 'Sparkline: one line, which a narrow container draws bare beside the number', spec: { spec: 'view/0', title: 'Visitors', query: { metrics: ['visitors'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors' } }] } },
  fans:    { label: 'Fan, two bands: response time by day, inside its quartiles, inside its least and most', spec: { spec: 'view/0', title: 'Response time, and how far it ranged', query: { metrics: ['response_time'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'area', encode: { x: 'date.day', y: 'response_time@min', y2: 'response_time@max' }, role: 'context' }, { mark: 'area', encode: { x: 'date.day', y: 'response_time@p25', y2: 'response_time@p75' }, role: 'context' }, { mark: 'line', encode: { x: 'date.day', y: 'response_time' } }] } },
  streamgraph: { label: 'Streamgraph: page views by day and channel, stacked about the middle', spec: { spec: 'view/0', title: 'Page views by channel', query: { metrics: ['pageviews'], by: ['date.day', 'channel'], range: '28d' },
            layers: [{ mark: 'area', encode: { x: 'date.day', y: 'pageviews', color: 'channel' }, stack: 'center' }] } },
  slopegraph: { label: 'Slopegraph: visitors by channel, one whole week against the next', spec: { spec: 'view/0', title: 'Visitors by channel, week on week', query: { metrics: ['visitors'], by: ['date.week', 'channel'], range: '14d' },
            layers: [{ mark: 'line', encode: { x: 'date.week', y: 'visitors', color: 'channel' } }] } },
  cumulative: { label: 'Cumulative flow: sign-ups so far, by day and channel', spec: { spec: 'view/0', title: 'Sign-ups so far', query: { metrics: ['signups'], by: ['date.day', 'channel'], range: '28d' },
            layers: [{ mark: 'area', encode: { x: 'date.day', y: 'signups@running', color: 'channel' }, stack: 'zero' }] } },
  calendar: { label: 'Calendar heatmap: visitors by weekday and week', spec: { spec: 'view/0', title: 'Visitors, day by day', use: 'heatmap', query: { metrics: ['visitors'], by: ['weekday', 'date.week'], range: '28d' } } },
  stripes: { label: 'Stripes: net subscribers by day, one cell each, on the diverging ramp: a day near no change is neutral', spec: { spec: 'view/0', title: 'Net subscribers', query: { metrics: ['net_subscribers'], by: ['date.day'], range: '28d' },
            layers: [{ mark: 'cell', encode: { x: 'date.day', color: 'net_subscribers' } }] } },
  // A correlation matrix: the catalog states that a correlation runs from -1 to 1, so zero is the ramp's neutral middle.
  correlogram: { label: 'Correlogram: how far each assumption moves with each other, from -1 to 1', spec: { spec: 'view/0', title: 'How the assumptions move together', use: 'heatmap', query: { metrics: ['correlation'], by: ['factor', 'other_factor'], range: '28d' } } },
  // The same matrix with each pair's value said in its cell: the plot's `text`, drawn in a grid. A highlight table.
  highlight: { label: 'Highlight table: the correlogram, with each correlation said in its cell', spec: { spec: 'view/0', title: 'How the assumptions move together', query: { metrics: ['correlation'], by: ['factor', 'other_factor'], range: '28d' },
            layers: [{ mark: 'cell', encode: { y: 'factor', x: 'other_factor', color: 'correlation' } }, { mark: 'text', encode: { y: 'factor', x: 'other_factor', text: 'correlation' } }] } },
  // The same matrix as circles: a dot for each pair, sized by how far its correlation is from zero and painted by which side it is on.
  circles: { label: 'Correlogram, as circles: sized by how strong each correlation is, and painted by its sign', spec: { spec: 'view/0', title: 'How the assumptions move together', query: { metrics: ['correlation'], by: ['factor', 'other_factor'], range: '28d' },
            layers: [{ mark: 'dot', encode: { y: 'factor', x: 'other_factor', size: 'correlation', color: 'correlation' } }] } },
  // A grid on two binned quantities: the square-binned form of a hexbin and of a 2D density plot.
  bins2d:  { label: '2D histogram: page views by load time and page weight, a square bin for each pair', spec: { spec: 'view/0', title: 'Load time by page weight', use: 'heatmap', query: { metrics: ['pageviews'], by: ['page_weight', 'load_time'], range: '28d' } } },
  adjacency: { label: 'Adjacency matrix: page views by page and the page gone to next', spec: { spec: 'view/0', title: 'From page to page', use: 'heatmap', query: { metrics: ['pageviews'], by: ['page', 'next_page'], range: '28d' } } },
  embedding: { label: 'Embedding scatter: search terms, set out in two components', spec: { spec: 'view/0', title: 'Search terms', query: { metrics: ['embed_x', 'embed_y'], by: ['term'], range: '28d' },
            layers: [{ mark: 'dot', encode: { x: 'embed_x', y: 'embed_y' } }] } },
  stem:    { label: 'Stem-and-leaf: load times, the seconds and the tenths under each', spec: { spec: 'view/0', title: 'Load times', query: { metrics: ['requests'], by: ['load_stem'], range: '28d' },
            layers: [{ mark: 'text', encode: { y: 'load_stem', text: 'load_stem' } }, { mark: 'text', encode: { y: 'load_stem', text: 'load_stem@leaves' } }] } },
  // The `link` mark (step 8 of docs/archive/uncommon-coverage-plan.md). Swept, with its golden scenes, in test/flow.test.ts.
  sankey:  { label: 'Sankey: visitors from channel to the section they land in', spec: { spec: 'view/0', title: 'Where visitors land', use: 'sankey', query: { metrics: ['visitors'], by: ['channel', 'landing'], range: '28d' } } },
  through: { label: 'Sankey through a page: where its visitors came from, and where they went next', spec: { spec: 'view/0', title: 'Through the pricing page', use: 'sankey', query: { metrics: ['pageviews'], by: ['came_from', 'page'], range: '28d', through: { page: '/pricing' } } } },
  // What a line and an area take beyond the trend (docs/archive/uncommon-coverage-plan.md, step 3). Each is swept, and has its
  // golden scenes, in test/coverage.test.ts, and what each one is is in test/uncommon.test.ts.
  connected: { label: 'Connected scatterplot: visitors against sign-ups, joined day by day', spec: { spec: 'view/0', title: 'Visitors and sign-ups, day by day', layers: [{ mark: 'line', encode: { x: 'visitors', y: 'signups' } }, { mark: 'dot', encode: { x: 'visitors', y: 'signups' } }], query: { metrics: ['visitors', 'signups'], by: ['date.day'], range: '28d' } } },
  ecdf:    { label: 'ECDF: the share of page views that loaded within each time, as steps over the bins', spec: { spec: 'view/0', title: 'Loaded within', layers: [{ mark: 'line', encode: { x: 'load_time', y: 'pageviews@cumulative' } }], query: { metrics: ['pageviews'], by: ['load_time'], range: '28d' } } },
  bump:    { label: 'Bump chart: six pages by their place in each week, first at the top', spec: { spec: 'view/0', title: 'Pages by rank, week by week', layers: [{ mark: 'line', encode: { x: 'date.week', y: 'visitors@rank', color: 'page' } }], query: { metrics: ['visitors'], by: ['date.week', 'page'], range: '28d', limit: 6 } } },
  difference: { label: 'Difference: revenue by day against the period before, a gain where it is ahead and a loss where it is behind', spec: { spec: 'view/0', title: 'Revenue against the period before', layers: [{ mark: 'area', encode: { x: 'date.day', y: 'revenue@previous', y2: 'revenue' }, paint: 'direction', role: 'context' }, { mark: 'line', encode: { x: 'date.day', y: 'revenue' }, series: 'previous', role: 'comparison' }, { mark: 'line', encode: { x: 'date.day', y: 'revenue' } }], query: { metrics: ['revenue'], by: ['date.day'], range: '28d', compare: 'previous' } } },
  // What rows, bars, ticks and rules took in step 4 of the same plan. They are swept, and have their golden scenes, in test/uncommon-rows.test.ts.
  pyramid: { label: 'Population pyramid: visitors by age band, women to one side and men to the other', spec: { spec: 'view/0', title: 'Visitors by age and sex', layers: [{ mark: 'bar', encode: { y: 'age', x: 'visitors', color: 'sex' }, stack: 'diverge' }, { mark: 'text', encode: { y: 'age', text: 'age' } }], query: { metrics: ['visitors'], by: ['age', 'sex'], range: '28d' } } },
  likert:  { label: 'Likert chart: answers to five statements, disagreement to one side and agreement to the other', spec: { spec: 'view/0', title: 'What visitors say', layers: [{ mark: 'bar', encode: { y: 'question', x: 'responses', color: 'answer' }, stack: 'diverge' }, { mark: 'text', encode: { y: 'question', text: 'question' } }], query: { metrics: ['responses'], by: ['question', 'answer'], range: '28d' } } },
  strip:   { label: 'Strip plot: visitors by channel, a dot for each of fifteen countries', spec: { spec: 'view/0', title: 'Visitors by channel, country by country', layers: [{ mark: 'dot', encode: { y: 'channel', x: 'visitors', detail: 'country' } }, { mark: 'text', encode: { y: 'channel', text: 'channel' } }], query: { metrics: ['visitors'], by: ['channel', 'country'], range: '28d' } } },
  marimekko: { label: 'Marimekko: visitors by channel and device, a column as wide as its channel\'s share', spec: { spec: 'view/0', title: 'Channels by device', layers: [{ mark: 'bar', encode: { x: 'channel', y: 'visitors', color: 'device', size: 'visitors' }, stack: 'normalize' }], query: { metrics: ['visitors'], by: ['channel', 'device'], range: '28d' } } },
  rug:     { label: 'Rug: search terms in two components, with a stroke along the foot for each', spec: { spec: 'view/0', title: 'Search terms, and where they fall', query: { metrics: ['embed_x', 'embed_y'], by: ['term'], range: '28d' },
            layers: [{ mark: 'dot', encode: { x: 'embed_x', y: 'embed_y' } }, { mark: 'tick', encode: { x: 'embed_x' } }] } },
  ohlc:    { label: 'OHLC: response time by day, from its least to its most, opening to the start and closing to the end', spec: { spec: 'view/0', title: 'Response time by day', layers: [{ mark: 'rule', encode: { x: 'date.day', y: 'response_time@min', y2: 'response_time@max' }, role: 'primary' }, { mark: 'tick', encode: { x: 'date.day', y: 'response_time@open' }, align: 'start' }, { mark: 'tick', encode: { x: 'date.day', y: 'response_time@close' }, align: 'end' }], query: { metrics: ['response_time'], by: ['date.day'], range: '28d' } } },
  qq:      { label: 'Q-Q plot: load time quantiles against a normal curve\'s, and the line they would lie on', spec: { spec: 'view/0', title: 'Load time against a normal curve', query: { metrics: ['load_normal', 'load_quantile'], by: ['quantile'], range: '28d' },
            layers: [{ mark: 'rule', encode: { x: 0, y: 0, x2: 6, y2: 6 } }, { mark: 'dot', encode: { x: 'load_normal', y: 'load_quantile' } }] } },
  // What the recreations of FiveThirtyEight's charts found no sample of (December 7, 2026): each is today's marks, written as layers.
  // A list whose bars are divided by a second dimension and stacked from zero, as the population pyramid's are about it.
  divided: { label: 'Stacked list: visitors by channel, each bar divided by device', spec: { spec: 'view/0', title: 'Visitors by channel and device', query: { metrics: ['visitors'], by: ['channel', 'device'], range: '28d' },
            layers: [{ mark: 'bar', encode: { y: 'channel', x: 'visitors', color: 'device' }, stack: 'zero' }, { mark: 'text', encode: { y: 'channel', text: 'channel' } }, { mark: 'text', encode: { y: 'channel', text: 'visitors' }, align: 'end' }] } },
  // A scatter's trend is the engine's: a companion on each row, which a `line` joins. A `rule` of four numbers, as the Q-Q plot's, is a reference an author knows beforehand, and not the data's.
  fitted:  { label: 'Scatter with its trend: conversion rate against page views by page, and the engine\'s straight line through them', spec: { spec: 'view/0', title: 'Page views against conversion', query: { metrics: ['pageviews', 'page_conversion'], by: ['page'], range: '28d' },
            layers: [{ mark: 'dot', encode: { x: 'pageviews', y: 'page_conversion' } }, { mark: 'line', encode: { x: 'pageviews', y: 'page_conversion@fit' } }] } },
  // Distributions laid over one another: an area for each device, each a tint, and its line over it.
  overlap: { label: 'Overlapping distributions: page views by load time, an area for each device', spec: { spec: 'view/0', title: 'Load time by device', query: { metrics: ['pageviews'], by: ['load_time', 'device'], range: '28d' },
            layers: [{ mark: 'area', encode: { x: 'load_time', y: 'pageviews', color: 'device' }, role: 'context' }, { mark: 'line', encode: { x: 'load_time', y: 'pageviews', color: 'device' } }] } },
};
