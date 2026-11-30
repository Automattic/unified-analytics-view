/**
 * Leonardo color definitions.
 *
 * Paste the export from leonardocolor.io directly between the markers below.
 * The Leo shim captures constructor arguments for our token generator.
 */

import { readFileSync } from 'node:fs';

// ─── Shim: captures Leonardo web UI constructor calls ───────
const _colors = [];
let _theme = null;
const Leo = {
  Color: class Color {
    constructor(opts) {
      Object.assign(this, opts);
      _colors.push(this);
    }
  },
  Theme: class Theme {
    constructor(opts) {
      _theme = {
        backgroundColor: opts.backgroundColor?.name,
        colors: opts.colors?.map((c) => c.name),
        lightness: opts.lightness,
        contrast: opts.contrast,
        saturation: opts.saturation,
        formula: opts.formula,
      };
    }
  },
};

// ─── Paste Leonardo web UI export below ─────────────────────
// Seeded from the Spacefast library's Figma variables (its "Primitives" and
// "Color" collections, read 2026-10-07). Their colours are the key colours; the
// ramps and names are ours. Tune at leonardocolor.io and paste back.
// Local edits to re-apply after re-pasting:
//  - Every ramp has the same 10 ratios, so a step number means the same contrast
//    in each. Ratios are against the page: Spacefast's canvas in light and ink
//    in dark, which is neutral-200 (ratio 1) in both. The steps are not evenly
//    spaced: each is where Spacefast's colours cluster.
//  - 100 (-1.06) is past the page: paper in light, black in dark. Light cards
//    rise by going lighter than the page. White and black are not ramp steps:
//    they are color.white and color.black in base.tokens.json.
//  - 300 to 500 (1.07, 1.16, 1.35) are the surface stack: rule, then raised and
//    rule-deep, then primary-soft in light; surface, surface-2, then border and
//    surface-3 in dark. 400 is also the light marker.
//  - 600 (2.2) is the input border in both themes.
//  - 700 (5) is the text-safe step: Spacefast's muted, info and the -text
//    states. It holds 4.5:1 down to a 300 surface.
//  - 800 (7.5) is dark muted text, 900 (11.3) ink-soft and the bright dark
//    states, 1000 (17) ink, dark text and the dark marker.

// canvas, input, muted, dark/surface-3, ink
let neutral = new Leo.Color({
  name: "Neutral",
  colorKeys: ['#F7F5EF','#A9A59A','#6E6A5E','#2C2924','#0C0C0C'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// marker, marker-text: the brand accent
let lime = new Leo.Color({
  name: "Lime",
  colorKeys: ['#D8F24B','#5C6614'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// state/info-bright, state/info
let blue = new Leo.Color({
  name: "Blue",
  colorKeys: ['#5ACDFF','#0065DB'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// state/warning, -text, -foreground
let amber = new Leo.Color({
  name: "Amber",
  colorKeys: ['#FBB605','#8A5E00','#3A2400'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// state/success, -text
let green = new Leo.Color({
  name: "Green",
  colorKeys: ['#8BE583','#2F7A2A'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// state/error
let red = new Leo.Color({
  name: "Red",
  colorKeys: ['#EB0E00'],
  ratios: [-1.06,1,1.07,1.16,1.35,2.2,5,7.5,11.3,17],
  colorSpace: "CAM02p",
  smooth: true
});

// The qualitative hues: six seeds, one per ramp, named qual-*, apart from the state ramps
// above. A ramp here has only the steps a chart needs, each a contrast against the page:
// 100 is a tint, clear of the surface and no more (1.35); 200 is what a mark needs (3);
// 300 is what text needs (5). Each is seeded by a constant, the hue at its brightest.
const R = [1.35,3,5];
const hue = (name, ...keys) => new Leo.Color({ name: "Qual " + name, colorKeys: keys, ratios: R, colorSpace: "CAM02p", smooth: true });
// Each is seeded by the constant of its name in base.tokens.json, the colour a chart paints that series with, so a
// ramp and its series colour cannot drift apart.
const seed = (name) => JSON.parse(readFileSync(new URL('./base.tokens.json', import.meta.url), 'utf-8')).color.constant[name].$value.hex;
let steel = hue("Steel", seed('steel'), '#1d1bb1', '#7aaff5');
let teal = hue("Teal", seed('teal'), '#00b0bd', '#003d4d');
let grass = hue("Grass", seed('grass'), '#00574d');
// constant.chartreuse is Spacefast's brand green. Its second key is Spacefast's text green, for the ramp to pass through
// as it darkens. The steps Spacefast states for itself take the place of the ones made here: qualitative.json.
let chartreuse = hue("Chartreuse", seed('chartreuse'), '#007d26');
let orange = hue("Orange", seed('orange'), '#ff5e00', '#650124');
let rose = hue("Rose", seed('rose'), '#ec1371', '#750039');

// The sequential ramp is not made here: its steps are chosen by hand, in sequential.json.

// The diverging ramp, for a value that is quantized to colour and crosses zero: two arms, "below" and "above", that
// meet in a neutral step, neutral.600 (2.2). They say which side of zero, never good or bad: that is the delta's.
// Each arm has four steps, numbered from the one nearest the middle (100) to the one farthest (400), at ratios of
// its own against the page: each is 1.46 from its neighbour, and the first is 1.45 from the middle. No new hue:
// each is seeded by its constant and by fewer of its ramp's other keys. Below has the steel ramp's light key and not
// its indigo, which made the deepest step a brighter blue than the three before it. Above has the orange constant
// alone, since the orange ramp's other two keys turn it crimson as it deepens, and a red arm reads as bad.
const D = [3.2,4.7,6.85,10];
const arm = (name, ...keys) => new Leo.Color({ name: "Div " + name, colorKeys: keys, ratios: D, colorSpace: "CAM02p", smooth: true });
let below = arm("Below", seed('steel'), '#7aaff5');
let above = arm("Above", seed('orange'));

let Untitled = new Leo.Theme({
  colors: [neutral,lime,blue,amber,green,red,steel,teal,grass,chartreuse,orange,rose,below,above],
  backgroundColor: neutral,
  lightness: 97,
  contrast: 1,
  saturation: 100,
  output: "HEX",
  formula: "wcag2"
});
// ─── End paste ──────────────────────────────────────────────

export default {
  colors: _colors.map((c) => ({
    name: c.name,
    colorKeys: c.colorKeys,
    ratios: c.ratios,
    colorspace: c.colorSpace || c.colorspace,
    smooth: c.smooth ?? false,
  })),
  theme: _theme,
};
