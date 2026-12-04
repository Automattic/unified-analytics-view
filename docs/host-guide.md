# Putting `<ua-view>` in a host

For someone drawing charts in an app that is not this repository. It says only what a host has been seen to need: Spacefast's Stats drawer is the one host so far, and what follows was proved there on December 3, 2026.

## What a host hands a view

Three things, as properties: `spec`, `result` and `catalog`. A fourth, `rules`, is the container's say.

```js
defineUaView();
view.rules = { locale: 'en' };
view.catalog = catalog; view.spec = spec; view.result = result;
```

- **Take the result and the catalog from an adapter, not by hand.** `adapt(answer)` in `packages/spacefast` turns one answer of Spacefast's query API into a query, a result and a catalog, and refuses what it cannot say truthfully. A result built by hand is checked by nothing, and is where an upgrade breaks. Spacefast's Now view still builds its results by hand, and is the part that broke.
- **A spec is marks and encodings, and nothing else.** No size, no colour, no breakpoint. A histogram is one layer: `{ "mark": "bar", "encode": { "x": "<binned dimension>", "y": "<metric>" } }`.
- **Read the refusal.** A spec or an answer the view cannot draw is refused with a message that names the fix. `check()` in `packages/agent` gives the same message with no browser.

## What the container decides

A view is sized, themed and worded by where it lands. A host sets these on the element round the view, once.

| To set | How |
|---|---|
| The size of everything | `font-size` on the container. A view's type is its container's, and every gap and height in it is in em of that. Nothing follows the page's root |
| The room | A `.ua-stack` round a view that takes its natural height, or a `.ua-row` with a height, in em, round one that is handed a box. Adopt `SURFACE_CSS` where the view stands |
| The language of its numbers and words | `rules.locale`. Left out, a view takes the page's `lang`, which is wrong for an overlay on someone else's page |
| Colours, faces, strokes | The `--ua-charts-*` tokens (`packages/dom/src/tokens.ts`), on any ancestor. Each has a fallback |
| One view's colour | Set the token on that view's own container. Spacefast's scroll histogram takes the tint with `--ua-charts-color-series-1: var(--ua-charts-color-series-1-soft)` on its card |

Two cautions:

- **Do not give `--ua-charts-font-size-label` in em**, other than `1em`: it applies twice. Size a view by its container's `font-size`.
- **A pixel face needs whole pixels.** Ans Mono is eight to the em, so Spacefast sets its two sizes in em on a whole step of its grid: `round(0.615em, 4px)`.

## Waiting for a view

A view paints a few frames after it is handed its inputs. It says where it stands in its `state` attribute:

- `drawn`: painted and fitted.
- `refused`: saying what is wrong, in place of the view.
- `loading`: an input is still to come.

It is absent from the moment an input changes until the view has caught up. `ua-drawn` and `ua-refused` are the same as events, and both bubble.

A test waits on `ua-view[state="drawn"]`. It does not wait on, or read, the classes inside the view's shadow root: those are the view's own and change.

## Taking a new version

Until the packages are published, a host keeps a copy of their source. `scripts/copy-to-host.sh <host>/packages` writes it, byte for byte, with the commit it copied. Keep no patch in the copy: a change the host needs is made here first.

The copy imports with `.ts` extensions, so a tsconfig in the host that typechecks it sets `allowImportingTsExtensions`. This repository typechecks the copied packages under a host's stricter flags (`tsconfig.strict.json`).

## What this does not tell you

How a view looks. `check()` and the tests lay nothing out, so a view's size and fit are seen only in a browser. Look at the view at the size it will have before trusting it.
