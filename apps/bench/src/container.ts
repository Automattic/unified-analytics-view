import { UaView } from '@unified-analytics/dom';
import { catalog, runQuery } from '@unified-analytics/fixtures';
import { register, samples } from './setup.ts';

/* An unthemed view is sized by its container's type and not by the page's root (reference, Decided 82). Three
 * containers that say their own font-size, and one that says none and so follows the page: moving the root moves
 * the last alone. Everything in a section is in em, so a section is the same picture at each size. */
const SIZES = ['11px', '13px', '20px', ''];
// The first three are of one series, and so in the text's own colour. The rest are what an unthemed view tells apart by
// the hues of the element's own: series, shares, a sequential ramp and a diverging one (tokens.ts, `named`).
const SHOWN = ['total', 'trend', 'pages', 'series', 'mix', 'heatmap', 'correlogram'];

register();
const views = document.querySelector('#views')!;
for (const size of SIZES) {
  const section = views.appendChild(document.createElement('section'));
  section.style.fontSize = size;
  section.dataset.size = size || 'page';
  const title = section.appendChild(document.createElement('h2'));
  for (const name of SHOWN) {
    const spec = samples[name]!.spec;
    const frame = section.appendChild(document.createElement('div'));
    frame.className = name === 'total' ? 'ua-row' : 'ua-stack';
    const view = frame.appendChild(new UaView());
    view.spec = spec; view.result = runQuery(spec.query, 'typical'); view.catalog = catalog;
  }
  const say = () => { title.textContent = (size || 'the page\'s own') + ': a label is ' + getComputedStyle(section.querySelector('ua-view')!).fontSize; };
  say(); document.addEventListener('change', () => requestAnimationFrame(say));
}
document.querySelector('#controls')!.addEventListener('change', (e) => { document.documentElement.style.fontSize = (e.target as HTMLInputElement).value; });
