import { CONTAINER_RULES } from './container.ts';
import type { Catalog, ContainerRules, Result, Spec } from './types.ts';

/* What a view is handed, checked before anything reads it: resolve() trusts its catalog and result, and its failures
 * would not name a fix. Every surface asks this first, the element and the agent's tools alike, so a host and an
 * author are told the same thing. */

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What each part of an answer is, for the message that says one is missing. */
const PARTS = {
  rows: 'an array of rows, one for each value of the query\'s dimensions, or one row where it has none',
  totals: 'the engine\'s total for each of the query\'s metrics, by name, and null where a metric has none, as { <a metric>: 1234 }',
  meta: 'what the answer is of, as { "compare": null, "notes": [] } at the least, with "range" where the query has one',
} as const;

/** What is said of a name the catalog does not carry, where the element checks its inputs and where resolve() does,
 * so that a host and an author read the same words: what the catalog has, and the two ways a name comes to be missing.
 * `field` is where it was asked: `query.metrics`, `query.by`, a board's `query.where`. `fix` is the first way, where
 * no query has been run yet to have a catalog of its own, as a board's has not. */
export function notInCatalog(kind: 'metric' | 'dimension', name: string, has: object, field: string, fix = 'Pass the catalog the query was run against'): string {
  return 'The catalog has no ' + kind + ' "' + name + '". It has: ' + (Object.keys(has).join(', ') || 'none') + '. ' + fix + ', or correct the name in ' + field + '.';
}

/** Throw, with a message that names the fix, where the spec, the result or the catalog is not what a view reads.
 * `together` is how this surface sets a spec and its result at once, said where the two do not answer each other. */
export function checkInputs(spec: Spec, result: Result, catalog: Catalog, together?: string): void {
  if (!isObject(spec) || !isObject(spec.query)) throw new Error('The spec has no "query". Add one, for example { "metrics": [<a metric>], "by": [<a dimension>] }.');
  // A list written as a bare value is the slip hand-written JSON makes, and core's failure for it names no fix.
  for (const [name, v] of [['query.metrics', spec.query.metrics], ['query.by', spec.query.by], ['layers', spec.layers]] as const)
    if (v != null && !Array.isArray(v)) throw new Error('The spec gives "' + name + '" as ' + JSON.stringify(v) + '. It is a list: write ' + JSON.stringify([v]) + '.');
  if (!isObject(result)) throw new Error('The result must be an object with "rows", "totals" and "meta". Pass what the query returned, whole.');
  for (const part of ['rows', 'totals', 'meta'] as const) {
    const v = result[part];
    if (part === 'rows' ? !Array.isArray(v) : !isObject(v))
      throw new Error('The result ' + (v == null ? 'has no "' + part + '"' : 'gives "' + part + '" as ' + JSON.stringify(v).slice(0, 40)) + ', and it needs it: ' + PARTS[part] + '. Pass what the query returned, whole.');
  }
  if (!isObject(catalog) || !isObject(catalog.metrics) || !isObject(catalog.dimensions)) throw new Error('The catalog needs "metrics" and "dimensions". Pass the catalog the query was run against.');
  const q = spec.query;
  (q.metrics || []).forEach((m) => { if (!Object.hasOwn(catalog.metrics, m)) throw new Error(notInCatalog('metric', m, catalog.metrics, 'query.metrics')); });
  (q.by || []).forEach((d) => { if (!Object.hasOwn(catalog.dimensions, d)) throw new Error(notInCatalog('dimension', d, catalog.dimensions, 'query.by')); });
  // A spec set a task before its result is painted against the last one, as rows of dashes. Every row answers the same
  // query, so the first one tells. A result with no rows is a valid answer, and its totals still name the metrics.
  // Companions are not asked for: `metric@previous` is rightly missing where there is no prior period.
  const row = result.rows[0], lacks = (has: object, f: string, where: string) => {
    if (!Object.hasOwn(has, f)) throw new Error('The result does not carry the query\'s "' + f + '" field: its ' + where + ' ' + (Object.keys(has).join(', ') || 'nothing') + '. Pass what this spec\'s query returned' + (together ? ', and where both change set them at once: ' + together : '') + '.');
  };
  if (isObject(row)) for (const f of [...(q.by || []), ...(q.metrics || [])]) lacks(row, f, 'rows have');
  (q.metrics || []).forEach((m) => lacks(result.totals, m, 'totals have'));
}

/** A context's rule set over the defaults, one level down as well: one that gives only a row's height keeps the default gap. */
export function rulesOver(given: Partial<ContainerRules> = {}): ContainerRules {
  const d = CONTAINER_RULES;
  return { ...d, ...given, axes: { ...d.axes, ...given.axes }, bare: { ...d.bare, ...given.bare }, rows: { ...d.rows, ...given.rows }, tldrValue: { ...d.tldrValue, ...given.tldrValue } };
}

/** Throw, with the fix, where a context's rules, laid over the defaults, give a switch a value it does not take. */
export function checkRules(rules: ContainerRules): void {
  if (!Array.isArray(rules.fit)) throw new Error('The rules need "fit", an array of fit rules. Leave it out to use the defaults.');
  if (rules.patterns != null && typeof rules.patterns !== 'boolean') throw new Error('The rules give "patterns" as ' + JSON.stringify(rules.patterns) + '. It is true or false: write true to show a pattern beside each series\' colour, or leave it out.');
  if (rules.definitions != null && typeof rules.definitions !== 'boolean') throw new Error('The rules give "definitions" as ' + JSON.stringify(rules.definitions) + '. It is true or false: write false for column headers that wear no mark of their definitions, or leave it out.');
  if (rules.select != null && typeof rules.select !== 'boolean') throw new Error('The rules give "select" as ' + JSON.stringify(rules.select) + '. It is true or false: write false where the host keeps no selection, or leave it out.');
  const above = ['instant', 'trend', 'always'];
  if (!above.includes(rules.tldrValue.above)) throw new Error('The rules give "tldrValue.above" as ' + JSON.stringify(rules.tldrValue.above) + '. It is one of: ' + above.join(', ') + '. Write "instant" to keep the number off a plot along time, or leave it out.');
}
