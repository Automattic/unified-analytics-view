import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    browser: 'chromium' | 'firefox' | 'webkit';
    /** Where the bench is, built as GitHub Pages serves it. */
    bench: string;
    /** Where a host of its own is: a page that is not the bench's, with one script and nothing else (host.ts). */
    host: string;
  }
}

/** The host's page. What a test asks of it is in the address: `theme` for the repository's tokens and faces, `late` for
 * the same with its faces as files, which a test may hold back, and `policy` for a strict content security policy. */
const PAGE = (sheet: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>A host</title><link rel="stylesheet" href="/host.css"><link rel="stylesheet" href="${sheet}"></head><body><script type="module" src="/host.js"></script></body></html>`;
/** Each frame has a place of its own, on whole px, so that none moves another as it changes size. The places are for the
 * widest frame a test asks for, and for the tallest view, or where every frame is a box, for that box (showAll). */
const CSS = `body { margin: 0; font: 14px sans-serif; display: grid; grid: auto-flow 1120px / repeat(auto-fill, 480px); align-items: start; justify-items: start; }
body.boxes { grid-auto-rows: 120px; }
body[hidden] { display: none; }`;
/** Nothing but what the page's own origin serves, and no string made into script or markup anywhere. */
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'";

export default async function setup({ provide }: TestProject) {
  const [bench, tokens] = ['../', '../../../packages/tokens/'].map((at) => new URL(at, import.meta.url).pathname) as [string, string], outDir = mkdtempSync(join(tmpdir(), 'ua-bench-'));
  // The bench as it is deployed, and the host's script as a host's own build makes it: one minified file.
  const quiet = { logLevel: 'error' as const, root: bench };
  await build({ ...quiet, build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 2000 } });
  const served = await preview({ ...quiet, build: { outDir }, preview: { port: 0, open: false } });
  const out = await build({ ...quiet, configFile: false, build: { write: false, target: 'esnext', chunkSizeWarningLimit: 2000, rollupOptions: { input: new URL('./host.ts', import.meta.url).pathname, output: { codeSplitting: false } } } });
  const script = ('output' in out ? out.output : []).flatMap((f) => (f.type === 'chunk' ? f.code : [])).join('');

  const theme = readFileSync(tokens + 'generated/tokens.css', 'utf8'), faces = ['ans-mono', 'ans-mono-scroll'].map((name) => ({ name, css: readFileSync(`${tokens}fonts/${name}.css`, 'utf8') }));
  const data = /url\(["']?data:font\/woff2;base64,([A-Za-z0-9+/=]+)["']?\)/;
  const files: Record<string, [type: string, body: string | Buffer]> = {
    '/host.css': ['text/css', CSS], '/host.js': ['text/javascript', script], '/none.css': ['text/css', ''],
    '/theme.css': ['text/css', theme + faces.map((f) => f.css).join('')], '/late.css': ['text/css', theme + faces.map((f) => f.css.replace(data, `url(/${f.name}.woff2)`)).join('')],
    ...Object.fromEntries(faces.map((f) => [`/${f.name}.woff2`, ['font/woff2', Buffer.from(data.exec(f.css)![1]!, 'base64')]])),
  };
  const host: Server = createServer((request, response) => {
    const url = new URL(request.url!, 'http://host'), asks = (name: string) => url.searchParams.has(name);
    if (url.pathname === '/') { response.writeHead(200, { 'content-type': 'text/html', ...(asks('policy') && { 'content-security-policy': POLICY }) }).end(PAGE(`/${asks('late') ? 'late' : asks('theme') ? 'theme' : 'none'}.css`)); return; }
    const file = files[url.pathname];
    if (file) response.writeHead(200, { 'content-type': file[0] }).end(file[1]); else response.writeHead(404).end();
  });
  await new Promise<void>((done) => host.listen(0, '127.0.0.1', done));

  provide('bench', served.resolvedUrls!.local[0]!);
  provide('host', `http://127.0.0.1:${(host.address() as AddressInfo).port}/`);
  return async () => { host.close(); await served.close(); rmSync(outDir, { recursive: true }); };
}
