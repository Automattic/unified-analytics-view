import type { DimensionDef, MetricDef, Polarity, Row, Unit } from './types.ts';
import { WORDS, checkWords, many, type Word, type Words } from './words.ts';

/* How a view says a number, a time and a name, and the words it says of its own. The forms are core's and the language
 * is where the view lands: a set of formatters is made for a locale and a table of words (`formats`), and whoever builds
 * a view's text is handed the one for its plan. Nothing here asks the machine what language it is in, so a scene is the
 * same on every machine that has the locale's data. */

// A time's fields, as timeOf reads them. The offset is matched and left where it is.
const TIME = /^(\d{4})(?:-(\d\d)(?:-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(?:Z|[+-]\d\d(?::?\d\d)?)?)?)?)?$/, WEEK = /^(\d{4})-W(\d\d)$/;
export const CHAR_W = 0.495; // rough advance of a character of the label face, in em of it
/** The language a view speaks where its container names none. */
export const LOCALE = 'en-US';

/** A bucket of time, read as the engine wrote it: the date and the time of day are read from the string, and an offset
 * ("Z", "+02:00") is not applied. An engine names a bucket by the clock where it cut it, so "2026-09-08T00:00:00+02:00" is
 * Sep 8 on every machine, and the viewer's zone is never asked. The forms: a day, "2026-09-08"; a day and time, with a "T" or
 * a space, seconds or not, a fraction or not, an offset or not; a month, "2026-09"; a year, "2026", which may come as
 * the number 2026; an ISO week, "2026-W36", which is the Monday it starts on. Anything else is refused. `t` is that clock
 * time as if it were UTC, and `form` how it is said.
 * ponytail: the grain is read from the value, since neither the catalog nor the result states it. So the midnight bucket
 * of an hourly result is a `day`, as a day is. When the result says its grain, branch on that here. */
export function timeOf(value: string | number): { t: number; form: 'year' | 'month' | 'hour' | 'day' } {
  // A year that comes as a number is the year in four digits: 800 is "0800".
  const iso = typeof value === 'number' && Number.isInteger(value) && value > 0 && value < 10000 ? String(value).padStart(4, '0') : String(value);
  const m = TIME.exec(iso), w = WEEK.exec(iso);
  let t = NaN;
  if (m) {
    const at = m[1] + '-' + (m[2] ?? '01') + '-' + (m[3] ?? '01') + 'T' + (m[4] ?? '00') + ':' + (m[5] ?? '00') + ':' + (m[6] ?? '00') + '.000Z';
    t = Date.parse(at);
    if (isNaN(t) || new Date(t).toISOString() !== at || m[1] === '0000') t = NaN;   // February 30 and 24:00 are no time, and are not carried over; nor is a year 0, which would be said as the year 1
  } else if (w) {
    const jan4 = Date.UTC(+w[1]!, 0, 4);                                   // always in week 1, which starts on the Monday on or before it
    t = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 86400000 + (+w[2]! - 1) * 7 * 86400000;
    if (!+w[2]! || new Date(t + 3 * 86400000).getUTCFullYear() !== +w[1]!) t = NaN;   // a week is in the year its Thursday is in
  }
  if (isNaN(t)) throw new Error('The time ' + JSON.stringify(value) + ' is not in a form a view reads. Send a day ("2026-09-08"), a day and time ("2026-09-08T15:00:00", "2026-09-08 15:00:00", with or without an offset such as "Z" or "+02:00"), a month ("2026-09"), a year ("2026") or an ISO week ("2026-W36"), or give the dimension the type "categorical" in the catalog for its values to be written as they come.');
  return { t, form: m && !m[2] ? 'year' : m && !m[3] ? 'month' : t % 86400000 ? 'hour' : 'day' };
}
/** The lengths a range is counted in, and how many of each make a day. `min` and not
 * `m`, which would read as a month. */
const RANGE_UNITS = { d: 1, h: 24, min: 1440 } as const;
/** A range an answer is over, as it is written: a count of days, hours or minutes, "28d", "6h", "1min", or "now",
 * which is null. One a view cannot say is refused. */
export function rangeParts(r: string | null | undefined): { count: number; unit: keyof typeof RANGE_UNITS } | null {
  const m = /^([1-9]\d*)(d|h|min)$/.exec(r || '');
  if (r !== 'now' && !m) throw new Error('The result has meta.range: ' + JSON.stringify(r) + ', and a view reads a range as a count of days, hours or minutes, "28d", "6h" or "1min", or as "now". Send one of those from the query layer, or leave meta.range out and the prose names no range.');
  return m ? { count: +m[1]!, unit: m[2] as keyof typeof RANGE_UNITS } : null;
}
/** The same in days, a part of one where it is shorter, or null for "now". */
export function rangeOf(r: string | null | undefined): number | null {
  const p = rangeParts(r);
  return p && p.count / RANGE_UNITS[p.unit];
}

// The calendars whose months and years begin and end where the Gregorian ones do.
const SAME_SPANS = ['gregory', 'buddhist', 'roc'];
// Money is in its currency's own units, dollars and not cents, and its unit is the currency's ISO 4217 code in lower case.
const CURRENCIES = new Set(Intl.supportedValuesOf('currency').map((c) => c.toLowerCase()));
const DIGITS: Record<string, number> = { bif: 0, clp: 0, djf: 0, gnf: 0, isk: 0, jpy: 0, kmf: 0, krw: 0, pyg: 0, rwf: 0, ugx: 0, uyi: 0, vnd: 0, vuv: 0, xaf: 0, xof: 0, xpf: 0,
  bhd: 3, iqd: 3, jod: 3, kwd: 3, lyd: 3, omr: 3, tnd: 3, clf: 4, uyw: 4 };
/** The decimals a currency has, by its unit: two for `usd`, none for `jpy`, three for `kwd`. They are the digits of its minor
 * unit in ISO 4217, by which an engine that counts money in cents counts. The table is held here since browsers do not
 * agree: Chrome gives none to eighteen currencies ISO gives two or three, the forint and the rupiah among them, and which
 * ones changes with its releases, where Safari goes by ISO. */
export const currencyDigits = (unit: string): number => DIGITS[unit] ?? 2;
const BYTES = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'], BYTE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte', 'petabyte'];
/** A list as a sentence says it: "a, b or c". */
export const orList = (items: readonly string[]): string => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1]);
/** The units a catalog may give a metric, beside a currency's code. The `Unit` type, the catalog schema's enum and `Formats.unit` are kept in step: a new unit is added to all three. */
export const UNITS: Unit[] = ['count', 'ratio', 'percent', 'ms', 's', 'bytes', 'rank'];
export function clip(s: string, n: number): string {
  n = Math.max(3, n);
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

export interface Delta {
  state: 'none' | 'new' | 'flat' | 'up' | 'down';
  text: string;
  paint: string;
  pct?: number;
}

/** A view's formatters, in one locale, and its words. */
export interface Formats {
  /** The locale they are made for, as it was asked. */
  locale: string;
  /** One of the view's own words (words.ts), by its name, filled with `values`. `count` picks the form of an entry that
   * depends on one, and is what `:plural` goes by. */
  say(word: keyof Words, values?: Record<string, string>, count?: number): string;
  /** A plain number: whole under ten thousand, and "10.5k" from there or where `compact`. */
  fmt(v: number | null | undefined, compact?: boolean): string;
  /** A whole number said bare, with nothing grouped and nothing cut short: a count in a sentence, "12 pages". */
  count(n: number): string;
  /** A share from 0 to 1, as a rate is said: whole from ten percent, a decimal under it. */
  pct(p: number): string;
  /** A bucket of time (`timeOf`): a day as "Sep 8", one on an hour as "Sep 8, 3 PM", a month as "Sep 2026", a year as "2026". */
  time(iso: string | number): string;
  /** A number in its metric's format, and a plain number where it has no metric. */
  metric(v: number, metric: MetricDef | undefined, compact?: boolean): string;
  /** A value in a unit, where there is a unit and no one metric to hand: a tick on a scale that several metrics share. */
  unit(v: number | null | undefined, unit: string, form?: 'compact' | 'exact'): string;
  /** A metric's value as its catalog entry sets it: in its unit. With no form it is what a readout says: a count whole
   * under ten thousand and "10.5k" from there, money as "$49.50" and "$63.5k" in its own currency, a rate as "12%", a time as "340ms" or
   * "2m 05s", bytes as "1.2 MB". `compact` is always the short form, and `exact` never is: a table cell, where the digits matter. */
  value(v: number | null | undefined, metric: MetricDef, form?: 'compact' | 'exact'): string;
  /** A dimension's value as its catalog entry sets it: a day as "Sep 8", an hour as "Sep 8, 3 PM", a country's code as its
   * name, a category as itself. A code the engine left empty is no value, and one that is not a code is said as it came. */
  dimension(v: Row[string], dim: DimensionDef): string;
  /** A bin by both its ends: "10–20", and in words where an end is below zero, since a dash there reads as a sign. */
  bin(start: Row[string], end: Row[string], dim?: DimensionDef): string;
  /** A range an answer is over (`rangeOf`): "last 28 days", "right now". */
  range(r: string | null | undefined): string;
  /** The change from what was to what is. With no current figure there is nothing to compare and nothing to say of it:
   * state `none` with no text, where no prior figure has "No prior period". A caller with an empty text adds no node and no clause. */
  delta(cur: number | null | undefined, prev: number | null | undefined, polarity: Polarity): Delta;
}

const plain = new Map<string, Formats>(), worded = new WeakMap<object, Map<string, Formats>>();
/** The formatters for a locale, a BCP 47 tag, and English where none is given, with a container's words over the
 * English ones where it hands any (`rules.words`). One set a locale and a table, made when first asked for. A tag that
 * is no locale is refused, and so is one this machine has no data for: Intl would answer for it in the machine's own
 * language, and a scene would then differ from one machine to the next. A word a view does not say is refused too. */
export function formats(locale: string = LOCALE, words?: Partial<Words>): Formats {
  if (words && !worded.has(words)) { checkWords(words); worded.set(words, new Map()); }
  const made = words ? worded.get(words)! : plain;
  let f = made.get(locale);
  if (!f) {
    let known: string[] = [];
    try { known = Intl.NumberFormat.supportedLocalesOf(locale); } catch { /* not a tag at all */ }
    if (!known.length) throw new Error('The locale ' + JSON.stringify(locale) + ' is not one a view can speak here. Give a BCP 47 language tag this machine has, such as "en-US", "de" or "pt-BR", or leave it out for English.');
    made.set(locale, (f = make(locale, words)));
  }
  return f;
}

function make(locale: string, words: Partial<Words> = {}): Formats {
  const PR = new Intl.PluralRules(locale), OR = new Intl.PluralRules(locale, { type: 'ordinal' });
  const say: Formats['say'] = (word, values = {}, count) => {
    const w: Word = words[word] ?? WORDS[word], form = typeof w === 'string' ? w : (count != null && w[(word === 'nth' ? OR : PR).select(count)]) || w.other;
    // A full stop that ends the sentence after a name that ends one already ("Petroleum Eng.", "Who?") is not said twice.
    return form.replace(/\{(\w+)(?::(lower|plural))?\}(\.$)?/g, (_: string, name: string, as?: string, stop?: string) => {
      const v = values[name] ?? '', said = as === 'plural' ? many(count ?? 0, v.toLowerCase()) : as ? v.toLowerCase() : v;
      return said + (stop && !/[.?!…]$/.test(said) ? stop : '');
    });
  };
  const NF = new Intl.NumberFormat(locale), CF = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  // A number that is said beside a unit of its own: a decimal at most, and no grouping. And one of two digits, for the seconds of "2m 05s".
  const N1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, useGrouping: false }), N2 = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
  // Percent points already rounded, said with the sign where the locale puts it: "12%", "12 %".
  const PF = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2, useGrouping: false });
  // The clock time was read as if it were UTC (timeOf), so it is said in UTC: as it was written.
  // A month and a year are the engine's, which are the Gregorian ones. A locale whose calendar has those same months and
  // years, counted from another start (Thai's Buddhist era, Taiwan's), says them in its own; any other says them in the
  // Gregorian calendar, since a Persian or a Hijri month runs over two of them and its name would not be the bucket's.
  // ISO 8601's calendar is the Gregorian one with no names for its months, so it is said as the Gregorian one, a day too.
  const cal = new Intl.DateTimeFormat(locale).resolvedOptions().calendar, span = SAME_SPANS.includes(cal) ? {} : { calendar: 'gregory' }, own = cal === 'iso8601' ? span : {};
  const MF = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC', ...span });           // Sep 2026
  const YF = new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC', ...span });                          // 2026
  const DF = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC', ...own });            // Sep 8
  const HF = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'UTC', ...own });   // Sep 8, 3 PM
  const RN = new Intl.DisplayNames(locale, { type: 'region' });                                                        // US: United States
  // The small k is the house's, put on what the locale writes for a thousand and on nothing beside it: a currency keeps the K of its own, "SEK 12.3k".
  // ponytail: a locale that writes a "K" of another meaning there would want it left.
  const short = (f: Intl.NumberFormat, v: number) => f.formatToParts(v).map((p) => (p.type === 'compact' ? p.value.replace('K', 'k') : p.value)).join('');
  const fmt: Formats['fmt'] = (v, compact) => (v == null ? '–' : compact || Math.abs(v) >= 10000 ? short(CF, v) : NF.format(v));
  // Percent points, as a rate is said: whole from ten, a decimal under it. Exact keeps two. The rounding is done here, so the locale only writes it.
  const pct = (x: number, exact?: boolean) => PF.format((exact ? +x.toFixed(2) : x >= 10 ? Math.round(x) : Math.round(x * 10) / 10) / 100);
  // One set of formatters a currency, made when first asked for: $1,234.50, then $49 and $49.50, then $63.5K. Each is told
  // its least decimals and its most: one that is left out is the browser's to fill in, and no two fill it in alike.
  const MONEY = new Map<string, [Intl.NumberFormat, Intl.NumberFormat, Intl.NumberFormat]>();
  function money(v: number, unit: string, form?: 'compact' | 'exact'): string {
    const cur = { style: 'currency', currency: unit.toUpperCase() } as const, digits = currencyDigits(unit), own = { ...cur, minimumFractionDigits: digits, maximumFractionDigits: digits };
    if (!MONEY.has(unit)) MONEY.set(unit, [new Intl.NumberFormat(locale, own),
      new Intl.NumberFormat(locale, { ...own, trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions),         // ES2023, so not in this target's types
      new Intl.NumberFormat(locale, { ...cur, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 })]);
    const [full, whole, less] = MONEY.get(unit)!;
    return form === 'exact' ? full.format(v) : form === 'compact' || Math.abs(v) >= 10000 ? short(less, v) : whole.format(v);
  }
  // The letters of a unit are English's own where the view is in English, and the locale's anywhere else: Intl writes
  // "1,2 Min." and "1,2 Mo" for it, as it writes a currency. One formatter a unit and a form, made when first asked for.
  const english = new Intl.Locale(locale).language === 'en', UNIT = new Map<string, Intl.NumberFormat>();
  const U = (unit: string, form: 'narrow' | 'short' | 'exact' | 'two') => {
    let f = UNIT.get(unit + ' ' + form);
    if (!f) UNIT.set(unit + ' ' + form, (f = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: form === 'short' || form === 'exact' ? 'short' : 'narrow',
      ...(form === 'exact' ? {} : { maximumFractionDigits: 1, useGrouping: false }), ...(form === 'two' && { minimumIntegerDigits: 2 }) })));
    return f;
  };
  // A length of time, from milliseconds, in the largest terms that read: "340ms", "1.2s", "2m 05s", "1h 05m".
  // ponytail: outside English the two terms are each Intl's, joined by a space, and the second keeps English's two digits.
  // A fall of a minute or more in a script that runs from the right leads with Intl's left-to-right mark, which may
  // order the second term wrongly: not yet seen in a browser. Intl.DurationFormat says both as one, where a host has it.
  function duration(ms: number): string {
    // What rounds to nothing has no sign: "0ms", and never "-0ms".
    const a = Math.abs(ms), neg = ms < 0 && a >= 0.05, sign = neg ? '-' : '', s = a / 1000, t = Math.round(s), of = (v: number) => (neg ? -v : v);
    const two = t < 3600 ? [Math.floor(t / 60), t % 60] as const : [Math.floor(t / 3600), Math.floor((t % 3600) / 60)] as const, [big, small] = t < 3600 ? ['minute', 'second'] as const : ['hour', 'minute'] as const;
    if (!english) return a < 999.5 ? U('millisecond', 'narrow').format(of(+a.toFixed(a < 10 ? 1 : 0))) : s < 59.95 ? U('second', 'narrow').format(of(+s.toFixed(1))) : U(big, 'narrow').format(of(two[0])) + ' ' + U(small, 'two').format(two[1]);
    if (a < 999.5) return sign + N1.format(+a.toFixed(a < 10 ? 1 : 0)) + 'ms';
    if (s < 59.95) return sign + N1.format(+s.toFixed(1)) + 's';
    return sign + N1.format(two[0]) + big[0] + ' ' + N2.format(two[1]) + small[0];
  }
  // Bytes in steps of a thousand, as the SI prefixes mean: "1.2 MB".
  function bytes(v: number): string {
    let a = Math.abs(v), i = 0;
    while (a >= 999.95 && i < BYTES.length - 1) { a /= 1000; i++; }
    const n = +a.toFixed(i ? 1 : 0), neg = v < 0 && n !== 0;                 // what rounds to nothing has no sign
    return english ? (neg ? '-' : '') + N1.format(n) + ' ' + BYTES[i] : U(BYTE_UNITS[i]!, 'short').format(neg ? -n : n);
  }
  // A value in the unit it came in, with every digit: "1,234 ms", and "1.234 ms" where the locale writes it so.
  const exactly = (v: number, letters: string, unit: string) => (english ? NF.format(v) + ' ' + letters : U(unit, 'exact').format(v));
  const unit: Formats['unit'] = (v, unit, form) => {
    if (v == null) return '–';
    const exact = form === 'exact';
    switch (unit) {
      case 'count': return exact ? NF.format(v) : fmt(v, form === 'compact');
      case 'ratio': return pct(v * 100, exact);                             // a rate from 0 to 1
      case 'percent': return pct(v, exact);                                 // percent points already, 0 to 100
      case 'ms': return exact ? exactly(v, 'ms', 'millisecond') : duration(v);
      case 's': return exact ? exactly(v, 's', 'second') : duration(v * 1000);
      case 'bytes': return exact ? exactly(v, 'B', 'byte') : bytes(v);
      // A tick on a scale of ranks is the bare number. ponytail: a rank that is no whole number is said as it came, digits and all.
      case 'rank': return !Number.isInteger(v) ? String(v) : form === 'compact' ? N1.format(v) : say('nth', { n: N1.format(v) }, Math.abs(v));
    }
    if (CURRENCIES.has(unit)) return money(v, unit, form);
    throw new Error('The unit "' + unit + '" has no format. Give the metric one of ' + UNITS.join(', ') + ' in the catalog, or a currency\'s ISO 4217 code in lower case ("usd"), or add a branch for it to Formats.unit in packages/core/src/format.ts.');
  };
  const value: Formats['value'] = (v, metric, form) => unit(v, metric.unit, form);
  const time: Formats['time'] = (iso) => { const { t, form } = timeOf(iso); return (form === 'year' ? YF : form === 'month' ? MF : form === 'hour' ? HF : DF).format(t); };
  // Not a method reaching through `this`: `formatBin` is this set's `bin`, taken off it and called bare.
  const dimension: Formats['dimension'] = (v, dim) => {
    if (v == null || (dim.values && v === '')) return '–';
    if (dim.values === 'country') return /^[A-Z]{2}$/.test(String(v)) ? RN.of(String(v)) ?? String(v) : String(v);
    // A quantity in a unit is written as a metric's value is: "90%", "1.2s".
    if (dim.type === 'number' && dim.unit && v !== '' && Number.isFinite(Number(v))) return unit(Number(v), dim.unit);
    return dim.type === 'time' ? time(typeof v === 'number' ? v : String(v)) : String(v);
  };
  return {
    locale, say, fmt, unit, value, time, dimension,
    count: (n) => N1.format(n),
    pct: (p) => pct(p * 100),
    metric: (v, metric, compact = false) => (metric ? value(v, metric, compact ? 'compact' : undefined) : fmt(v, compact)),
    bin(start, end, dim) {
      const of = (v: Row[string]) => (dim ? dimension(v, dim) : String(v));
      return end == null ? of(start) : say(Number(start) < 0 || Number(end) < 0 ? 'binTo' : 'bin', { start: of(start), end: of(end) });
    },
    range(r) {
      const p = rangeParts(r), count = p && { count: N1.format(p.count) };
      return !p ? say('now') : p.unit === 'd' ? say('lastDays', count!, p.count) : p.unit === 'h' ? say('lastHours', count!, p.count) : say('lastMinutes', count!, p.count);
    },
    delta(cur, prev, polarity) {
      if (cur == null) return { state: 'none', text: '', paint: 'ink.muted' };
      if (prev == null) return { state: 'none', text: say('noPrior'), paint: 'ink.muted' };
      if (prev === 0 && cur !== 0) return { state: 'new', text: say('isNew'), paint: 'ink.muted' };
      const p = (cur - prev) / Math.abs(prev);                                // against the size of what was, so a rise from below zero is a rise
      if (cur === prev || Math.abs(p) < 0.005) return { state: 'flat', text: say('noChange'), paint: 'ink.muted' };
      const up = p > 0, good = polarity === 'none' ? null : (polarity === 'up') === up;
      return { state: up ? 'up' : 'down', pct: p, text: say(up ? 'up' : 'down', { change: pct(Math.abs(p) * 100) }), paint: good == null ? 'ink.muted' : good ? 'delta.good' : 'delta.bad' };
    },
  };
}

/* The same in English, by the names they had before a view had a locale: for a test, and for a caller that is in no
 * view. What builds a view's text takes its plan's formatters and none of these (test/locale.test.ts holds that). */
const EN = formats();
export const fmt = EN.fmt, fmtPct = EN.pct, fmtTime = EN.time, formatMetric = EN.metric, formatUnit = EN.unit, formatValue = EN.value,
  formatDimension = EN.dimension, formatBin = EN.bin, rangeLabel = EN.range, delta = EN.delta;
