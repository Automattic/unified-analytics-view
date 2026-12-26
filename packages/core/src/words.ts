/* The words a view says of its own, in one table. Everything else it says is the catalog's (a label), the engine's (a
 * value) or the author's (a title, a layer's label). A container hands a view its own words with its rules
 * (`rules.words`), any of these and no others, and English is said for the rest.
 *
 * An entry is a template: `{name}` is filled with what the view has for it, already in the container's locale. A name
 * may ask for a form of what fills it: `{dimension:lower}` is a label as it stands inside a sentence (`lower`, below),
 * and `{dimension:plural}` is that in English and, of any count but one, its plural, which a translation simply does
 * not ask for. An entry that depends on a count gives a form for each plural category the language has
 * (Intl.PluralRules), and `other` for the rest.
 *
 * ponytail: the clauses of the sentence come in English's order, each from its own template. A language that orders
 * them otherwise needs the sentence as one template, which this is not yet. And the letters of a unit ("ms", "kB",
 * "2m 05s") are not here: they are symbols. English has its own and any other language has Intl's (`Formats.unit`). */

/** A template, or one for each plural category of a count, with `other` for those not named. */
export type Word = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

export const WORDS = {
  // A change from the period before, beside the number and in a list's column. The element draws the arrow that leads
  // one as its own, in the change's colour: a template that leads with another sign is shown as it is written.
  up: '▲ {change}', down: '▼ {change}', noPrior: 'No prior period', isNew: 'New', noChange: 'No change',
  onPrevious: '{change} on the previous period',
  // A range, a bin by both its ends, a place in an order.
  now: 'right now', lastDays: { one: 'last day', other: 'last {count} days' },
  lastHours: { one: 'last hour', other: 'last {count} hours' }, lastMinutes: { one: 'last minute', other: 'last {count} minutes' },
  bin: '{start}–{end}', binTo: '{start} to {end}',
  nth: { one: '{n}st', two: '{n}nd', few: '{n}rd', other: '{n}th' },
  // The number's note, the key to a unit's glyphs, and what stands in for marks with nothing to draw.
  sumOfDaily: 'Sum of daily counts', target: 'Target {value}', top: 'Top: {name}', eachIs: 'Each is {value}',
  // A notice says what it has none of and over what range: a list its dimension's values, any other view its metric.
  nothingYet: '{metric}: nothing yet', nothingOver: '{metric}: nothing recorded{over}', noneListed: 'No {dimension:plural}{over}',
  // The sentence: a metric's clause, what follows it of its change and its target, then what closes it.
  said: '{metric}: {value}{over}', saidNow: '{metric}: {value} right now.', over: ' in the {range}', overNow: ' right now', noFigure: 'no figure',
  saidUp: ', up {change} on the previous period', saidDown: ', down {change} on the previous period',
  saidLevel: ', level with the previous period', saidNoPrior: ', with no prior period to compare',
  saidTarget: ', {share} of its target of {target}', sentence: '{clauses}.',
  saidSumOfDaily: 'This is a sum of daily counts, not a unique count.',
  // What a limit left out, by the engine's own figure: in the sentence, and the name of its row in the table.
  saidOthers: 'The others have {value}.', others: 'Others',
  nothingRecorded: '{metric}: nothing recorded{over}.',
  topSaid: 'The top {dimension:lower} is {name}.', topSaidAt: 'The top {dimension:lower} is {name}, at {share}.',
  // What an answer is filtered to: a dimension held to values, or between two of them.
  filtered: 'Filtered to {filter}.', held: '{dimension:lower} {values}', heldFrom: '{dimension:lower} from {from}',
  heldFromTo: '{dimension:lower} from {from} to {to}', heldUpTo: '{dimension:lower} up to {to}',
  or: ' or ', comma: ', ', and: ', and ',
  // The readout, the table and the notes.
  soFar: 'so far', notShown: '{count} {dimension:plural} not shown', noData: 'No data', noDataOf: 'no data',
  // After a point's name, the series selected there where they are not all of them: a point is selected, to a screen
  // reader, only when all of it is.
  selectedOf: '{said}; selected: {names}',
  previous: 'previous period', theMost: 'the most {said}', counted: '{count} {dimension:plural}', by: '{a} by {b}', loading: 'Loading', total: 'Total',
  // A column of a row's change, over its values; and a treemap's table, a parent's row over its children's.
  change: 'Change', all: 'All',
} satisfies Record<string, Word>;

/** The table's entries by name. */
export type Words = Record<keyof typeof WORDS, Word>;

/** More than one of a dimension's values, by its label, in English: "pages", "countries", "statuses". */
export const plural = (label: string) => label.replace(/(s|x|z|ch|sh)$/i, '$1e').replace(/([^aeiou])y$/, '$1ie') + 's';
/** The languages that write every noun with a capital wherever it stands: German and Luxembourgish. */
const NOUNS = ['de', 'lb'];
/** The capitals a label has for standing at the head of a column: the only one of a word, before its small letters
 * ("Landing Page") or before a hyphen and a word that has some ("E-mail"), and a first word of one letter ("L'appareil"). */
const HEADS = /(?:^|[^\p{L}\p{N}])\p{Lu}(?=\p{Ll}[\p{Ll}\p{N}]*(?![\p{L}\p{N}])|-\p{Lu}?\p{Ll})|^\p{Lu}(?=[\s'’]\p{L}*\p{Ll})/gu;
/** A label as it stands inside a sentence: "landing page" for the catalog's "Landing Page". Any other capital is as the
 * catalog wrote it: an initialism's ("SKU", "UTM source"), one inside a name ("iOS", "WordPress"), a letter that stands
 * alone ("A/B"). So is all of a label in a language that writes every noun with one.
 * ponytail: a proper noun is told from no other word, so "Google campaign" is "google campaign": only the catalog could
 * say which it is. And the small letters are the ones most languages share, since a page's language is no sign of the
 * catalog's: a Turkish label with a capital I has the dot it should not. */
export const lower = (label: string, locale: string) => (NOUNS.includes(new Intl.Locale(locale).language) ? label : label.normalize().replace(HEADS, (head) => head.toLowerCase()));
/** A label for `n` of a thing, in English: itself for one, its plural for any other number. */
export const many = (n: number, label: string) => (n === 1 ? label : plural(label));

/** The plural categories a form of a count is named by (Intl.PluralRules). */
const CATEGORIES: string[] = ['zero', 'one', 'two', 'few', 'many', 'other'];
/** A container's words, checked: each is one a view says, and a template or a form for each count. */
export function checkWords(words: unknown): asserts words is Partial<Words> {
  if (!words || typeof words !== 'object' || Array.isArray(words)) throw new Error('The words are ' + JSON.stringify(words) + ', and they are a table: an object from an entry\'s name to its template, such as { "noData": "Keine Daten" }. Leave "words" out for English.');
  for (const [k, w] of Object.entries(words)) {
    if (!Object.hasOwn(WORDS, k)) throw new Error('The words have "' + k + '", which is not something a view says. It says: ' + Object.keys(WORDS).join(', ') + '. Correct the name, or remove it.');
    const forms = typeof w === 'string' ? [w] : w && typeof w === 'object' && typeof (w as { other?: unknown }).other === 'string' ? Object.values(w) : null;
    if (!forms || forms.some((f) => typeof f !== 'string')) throw new Error('The words give "' + k + '" as ' + JSON.stringify(w) + '. Give a template, as English has it (' + JSON.stringify(WORDS[k as keyof Words]) + '), or one for each plural form of a count, with "other" among them.');
    // A form under a name that is no plural category would never be said, and the count it was for would take `other`.
    const odd = typeof w === 'object' ? Object.keys(w).find((c) => !CATEGORIES.includes(c)) : undefined;
    if (odd) throw new Error('The words give "' + k + '" a form for "' + odd + '", which is no plural category. A form is one of ' + CATEGORIES.join(', ') + ': correct the name, or remove it.');
  }
}
