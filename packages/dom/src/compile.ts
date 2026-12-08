import { SLACK, arranged, queried, type FitRule } from '@unified-analytics/core';

/* The fit-rule compiler: the same data core's fitTo() reads, as container queries.
 * Pure string work, so it runs and is tested with no DOM. */

/** What else changes when a rule applies, which its data cannot say: layout, then rule id, then a selector
 * inside the figure ('' is the figure itself), then declarations. Each layout module supplies its own. */
export type FitExtras = Record<string, Record<string, Record<string, string>>>;

/* Targets that are not a part. Ranked nodes carry data-rank, and each y tick has a grid line. A role's marks carry
 * data-role, and what is drawn on the second y axis data-axis: `role:comparison`, `axis:2`. */
const RANKED: Record<string, string> = {
  'x-tick.mid': '.uav-x-axis [data-rank]',
  'y-tick.ranked': ':is(.uav-y-axis, .uav-grid) [data-rank]',
  'rim.ranked': '.uav-rim [data-rank]',
};
// A rule set can arrive as JSON in markup, and every name below lands in a selector.
const NAME = /^[\w.:-]+$/;
function name(s: string, rule: FitRule, what: string): string {
  if (typeof s !== 'string' || !NAME.test(s)) throw new Error('Fit rule "' + rule.id + '" has ' + what + ' ' + JSON.stringify(s) + ', which is not a name. Use letters, digits, ".", ":" and "-" only.');
  return s;
}
function target(t: string, rule: FitRule, what: string): string {
  name(t, rule, what);
  for (const of of ['role', 'axis']) if (t.startsWith(of + ':')) return '[data-' + of + '="' + t.slice(of.length + 1) + '"]';
  return Object.hasOwn(RANKED, t) ? RANKED[t]! : '.uav-' + t.replace(/[.:]/g, '-');
}
/** The view painted beside the figure for a rule's `fallback`. */
const beside = (r: FitRule) => '.uav-fallback[data-rule="' + r.id + '"]';
const anyOf = (sel: string[]) => (sel.length > 1 ? ':is(' + sel.join(', ') + ')' : sel[0]!);

/** CSS for a set of fit rules. A rule names its container "view" or "plot"; in CSS they are `uav-view` and `uav-plot`, so a page's
 * own container named "view" does not answer these queries. Each need gets its own @container block: a query naming both axes is passed over
 * whole by a width-only container, so a rule's block need is simply inert until a layout hands the view a box.
 * A need is in em and is asked in em. The view is set in its label face (view.ts) and its plot inherits that, so an em
 * in a query on either is the size of the view's type, and a need follows it. Core's fitTo() is the same reading.
 * A query asks for half a pixel under the need (core's SLACK): at a fractional zoom a container laid out at exactly
 * its need measures a hair under it, and its part would go at the very size the rule says it fits.
 * Rules are written in order, so where two set the same thing the later one wins. */
export function compileFitRules(rules: FitRule[], extras: FitExtras = {}): string {
  // A rule whose need is the content's own (core's `queried`) is no query's to ask: the number's are applied by the
  // measured pass, which hands core what it read (measure.ts), and a list's whole rows by its own stylesheet (layouts/rows.ts).
  // A rule of the number with its marks (core's `arranged`) is the content's too, but it takes parts and sets switches
  // as a layout's rule does. So it is compiled, to answer to a word and not to a query: the figure names the ones that
  // hold (data-held), which the pass writes as core's fitTo() says them.
  return rules.filter((r) => queried(r) || arranged(r)).map((r) => {
    name(r.id, r, 'the id');
    // A rule is of a layout, or of a mark in whatever layout draws it. One of neither would be asked of every view.
    if (r.layout != null) name(r.layout, r, 'the layout');
    else if (!r.mark) throw new Error('Fit rule "' + r.id + '" names no layout. Give "layout", or "mark" for a rule that is its mark\'s in whatever layout draws it.');
    if (!r.needs || typeof r.needs !== 'object') throw new Error('Fit rule "' + r.id + '" has no "needs". Give the room its part needs, in em, for example { "inline": 21 }.');
    for (const k of ['hide', 'show'] as const) if (r[k] != null && !Array.isArray(r[k])) throw new Error('Fit rule "' + r.id + '" gives "' + k + '" as ' + JSON.stringify(r[k]) + '. It is a list: write ' + JSON.stringify([r[k]]) + '.');
    if (r.container !== 'view' && r.container !== 'plot') throw new Error('Fit rule "' + r.id + '" names the container ' + JSON.stringify(r.container) + '. Use "view" or "plot".');
    // A rule for one mark is for a view that holds it, which the figure says of itself. One with a `fallback` needs no
    // such word: the view beside the figure is there only where the rule is this view's (view.ts). The word is in
    // :where(), which weighs nothing: rules override one another by their order, and one for a mark is no heavier.
    // A rule for a kind of view (`has`) asks the same way, of what the figure says it has (core's hasOf).
    const fig = '.uav' + (r.layout != null ? '[data-layout="' + r.layout + '"]' : '') + (arranged(r) ? '[data-held~="' + r.id + '"]' : '') + (r.mark && !r.fallback ? ':where([data-marks~="' + name(r.mark, r, 'the mark') + '"])' : '') + (r.has ? ':where([data-has~="' + name(r.has, r, 'what the view has') + '"])' : '');
    const more = (r.layout != null && extras[r.layout]?.[r.id]) || {};
    const own = Object.entries(r.set ?? {}).map(([k, v]) => '--uav-' + name(k, r, 'the switch') + ': ' + name(v, r, 'the switch value') + ';').concat(more[''] ?? []).join(' ');
    const body = [
      r.hide?.length ? fig + ' ' + anyOf(r.hide.map((t) => target(t, r, 'the hide target'))) + ' { display: none; }' : '',
      r.show?.length ? fig + ' ' + anyOf(r.show.map((t) => target(t, r, 'the show target'))) + ' { display: block; }' : '',
      // The view gives way, whole, to the one painted beside it for the rule's preset (view.ts), and only where that
      // one is there and is this rule's: a layout may hold a mark the rule is not for, or have two such rules.
      r.fallback ? fig + ':has(~ ' + beside(r) + ') { display: none; }' : '',
      r.fallback ? fig + ' ~ ' + beside(r) + ' { display: block; }' : '',
      own ? fig + ' { ' + own + ' }' : '',
      ...Object.entries(more).filter(([sel]) => sel).map(([sel, decl]) => fig + ' ' + sel + ' { ' + decl + ' }'),
    ].filter(Boolean).map((line) => '  ' + line).join('\n');
    if (arranged(r)) return body && '/* ' + (r.layout ?? r.mark) + ' ' + r.id + ' */\n' + body.replace(/^ {2}/gm, '');
    return Object.entries(r.needs ?? {}).filter(([, em]) => em != null).map(([axis, em]) => {
      if ((axis !== 'inline' && axis !== 'block') || !Number.isFinite(em)) throw new Error('Fit rule "' + r.id + '" needs ' + JSON.stringify(r.needs) + '. Give "inline" or "block" as a number of em.');
      // A sum of needs is said to four places: 5.7 + 0.9 + 4.8 is 11.4, and not the float it adds up to.
      return '/* ' + (r.layout ?? r.mark) + ' ' + r.id + ' */\n@container uav-' + r.container + ' (' + axis + '-size < calc(' + +em!.toFixed(4) + 'em - ' + SLACK + 'px)) {\n' + body + '\n}';
    }).join('\n');
  }).filter(Boolean).join('\n');
}
