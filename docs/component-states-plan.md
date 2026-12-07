# Component states: plan

As of October 15, 2026. **Status: agreed in conversation on October 15; nothing is built.** It came out of the Figma audit after #23 (PR #31). That audit found that the Plot label set mixes three concerns on one list of variants. As a result it had gaps: no Paint × End, though the Sankey's right column and a reference line's words both draw one. This note sets one model for every atomic component, in Figma and in code, and the steps to reach it.

## 1. The model

1. **An atom's props are its content and the shared states, nothing else.** Nothing about where it sits or what it is for.
2. **Placement belongs to the parent.** Anchor or alignment, inset or padding, maximum width and truncation are set in the parent's definition, as overrides on the nested atom.
3. **Styling chosen by context belongs to the parent too.** Tone, halo, type size and a mass's lightness are a token override on the nested atom. They become a *parent* property only where that parent needs more than one value in the views: an axis with Tone = Axis | Paint, for example.
4. **A combination exists because a parent uses it.** So it cannot go missing. Paint × End is drawn the day the Sankey column is.
5. **Every atom supports every state**, even where a state looks the same as Default. A pointer passes over an atom whether or not a style is tied to it. The more universal a state, the lower in the tree it sits. The more discretionary an option, the higher.
6. **Focus is drawn by a layer underneath, not by the atom, and always at full strength.** No emphasis or opacity of the atom or its parent dims it. Every atom has the Focus state, and its look is always the shared focus indicator under it: the Focus outline (24:12) round a box, or a focus stroke along a path, both in `color-focus` at `stroke-width-focus`.

## 2. The states

| Property | Values | What it means | Lifetime | Set by |
|---|---|---|---|---|
| **Interaction** | Default, Hover, Active | The pointer is over this atom (Hover), or pressing it (Active) | Ephemeral | The user, on this atom |
| **Focus** | Boolean | This atom has the keyboard's place | Ephemeral | The user, on this atom |
| **Selected** | Boolean | The user picked this datum | Persistent | The user proposes it and the host keeps it (section 4) |
| **Emphasis** | Default, Highlighted, Dimmed | Brought forward or pushed back in reaction to something else: another atom's state, the data, or the view. Not an input on this atom | Follows its cause | The element |

These are four independent properties, not one list. An atom can be Selected, Hover and Focus at once, or Dimmed and Hover. Highlighted and Dimmed exclude each other, so they share one property.

**Decided October 15:**
- **Dimmed is in the set everywhere**, even where it looks the same as Default.
- **Selected and emphasis travel with the datum.** Every atom that stands for the same datum takes them: the mark, its label, its legend entry, its swatch, its row. A series hovered in the plot highlights its name at the line end and in the legend.
- **Disabled is left out** until something can be turned off, a series hidden from the legend for example.
- **Names:** Default for Rest, Selected for Chosen, Dimmed for Receded. Active means pressed, as `:active` does.

Examples of emphasis already in code, under their new names:
- **Dimmed:** the rest of the plot stands back while a series is in play (`keys.ts:264`); the rest of a row's dots stand back (`keys.ts:268`).
- **Highlighted:** the one line of a mass drawn whole (`keys.ts:266`); a chosen series' name underlined at the line end (`keys.ts:271`); the rug's tick drawn whole when its point is in play (`ranges.ts:27`).

A mass is not Dimmed. Every line of a split plot drawn light is styling its parent chooses for the whole set (rule 3). Only the line brought out of it is a state.

## 3. The atoms

Each one gets Interaction × Selected × Emphasis, and a Focus layer. A box gets the Focus outline, and a path gets a focus stroke.

| Atom (Figma) | State property today | To fix besides the missing states |
|---|---|---|
| _Bar shape 27:24 | Rest, Hover, Receded | |
| _Bar row shape 28:26 | Rest, Receded | |
| _Path shape 32:68 | Rest, Receded | Line's and Dot's `Mass` move to their parents |
| _Dot shape 34:232 | Rest, Hover, Receded | |
| _Arc shape 35:251 | Rest, Hover; Focus | Focus is a styling variant; make it the focus stroke layer |
| _Tick rug shape 35:311 | Rest, Active | Its Active is Highlighted |
| _Tick row shape 35:323 | Rest, Chosen, Receded | Its Chosen is Highlighted |
| _Link shape 39:455 | Rest, Hover, Receded | |
| _Band segment shape 40:412 | Rest, Hover | |
| _Box shape 40:516 | Rest, Hover | |
| _Cell shape 40:907 | Rest, Hover | |
| _Unit shape 40:1010, _Unit cell shape 40:1013 | Rest, Hover | |
| _Region shape 42:852, _Tile shape 42:857, _Hex shape 42:862 | Rest, Hover | |
| _Rule 113:19020 | Rest, Hover, Focus | Focus is a styling variant; make it the focus stroke layer |
| Plot label 113:19167 | Rest, Chosen | Its Chosen is Highlighted. Anchor, Tone, Halo, Inset and Truncate move to parents (section 5) |
| _Legend name 73:5716, _Legend value 73:5721 | Rest, Chosen | Its Chosen is Highlighted |
| Swatch 113:18912 | None | Size and Shape stay: they are what it is, not where it sits |
| Table / Cell 73:5615, Cell 73:5813 | None | |
| _Row state 73:6015 | Rest, Hover | It is itself a state layer; fold it into the row as that atom's states |

**Not atoms**, and so without the set:
- **Focus outline**, which is the layer underneath.
- **Tooltip**, a passing surface shown *because of* a state.
- **Glyph**, a letter of the number, which stands for no datum.

Everything else is a parent: axes, legends, keys, the sets that arrange marks (Bar / Stack, Cell / Grid…), the metric display and the views. A parent passes emphasis and selection down, and holds the placement and styling options of rules 2 and 3.

## 4. Selected needs an owner

Code has no selection today. What it calls chosen is Hover or Focus:
- a pointer choosing a point sets `data-active="pointer"`;
- the keys set `data-active="keys"` (`keys.ts:209-225`).
- Escape or the pointer leaving lets go.
- Enter, Space or a click *activates* (`rove.ts:21-67`): the activation fires once and nothing is kept.

Selected persists, so it has to outlive a re-render, and the host is the only party that does. The user's activation proposes a selection: the element dispatches an event naming the datum by its key. The host sets the selection back on the element, and the element marks every atom of that datum Selected. Keys are already stable and unique (CLAUDE.md), so a selection survives a new result where its datum does. A spec says nothing about selection: it is the element's state, like a size.

## 5. Plot label, worked through

| Property today | Under the model |
|---|---|
| Text | Stays (content) |
| State | Becomes Interaction × Selected × Emphasis, with a Focus layer |
| Anchor, Inset, Truncate | Move to the parent's layout: Y axis (End, Inset End), X axis (Middle), Line ends (Start, Inset Start, truncated), Point labels (Middle, truncated), Rule (Start or End), Sankey column (Start or End by side, truncated) |
| Tone | A fill variable override in the parent: `color-label-axis` on the axes, the node's paint everywhere else |
| Halo | An override in the parents that set labels over marks: Rule, Point labels, Box |
| Thinned (code only) | A visibility override in the parent. The measured pass decides it |

Line-end names and point labels are placed straight into the views today, with no parent component, which is how their options were pushed down into the atom. They need parents: **Line ends** and **Point labels**. The Sankey's labels go into **Link / Column** (39:475).

## 6. Code

The code has the same shape already in part:
- `label()` is the shared piece.
- Each layout's own rule places a label.
- The stylesheets of `keys.ts` are where the states are drawn.

It moves the rest of the way as follows.

- **The vocabulary is one constant.** Give the state attributes these names: `data-interaction="hover|active"`, `data-focus`, `data-selected`, `data-emphasis="highlighted|dimmed"`. Name them once, beside `rove.ts`, and have every painter and stylesheet read them from there.
- **Retire the old attributes.** `data-active` (which says how a thing was chosen, and clashes with `:active`) and `data-chosen` (which is emphasis) go.
- **Emphasis is set, not inferred.** Today Dimmed is a `:has()` selector over the plot. Instead, the element relays a datum's state to every atom of it and writes Highlighted or Dimmed on each one, so an atom's rule reads its own attribute.
- **`label()` loses `tone` and `truncate`.** Each parent's rule sets `--uav-paint` and its own width. The underline of a highlighted label moves from `keys.ts` into the label's own stylesheet, so the atom owns its states in both places.
- **Labels stay pointer-transparent** (`pointer-events: none`): the mark is the target. They support Hover and Active as rule 5 says, but receive them only by relay.

## 7. Steps

Each step is a PR with its Figma half made at the same time, as #23 and #31 were.

1. **Plot label pilot.**
   - In Figma: rebuild Plot label as Text with Interaction × Selected × Emphasis and a Focus layer. Move its options into parents, and build the **Line ends** and **Point labels** parents. Put the Sankey labels into Link / Column.
   - In code: `label()` without `tone` and `truncate`, and the label's states in its own sheet.
   - Done when every instance in the file still draws as before and the bench is unchanged.
2. **The state vocabulary in code.**
   - Add the constant of section 6.
   - `rove.ts` and `keys.ts` write Interaction, Focus and Emphasis by relay; `data-active` and `data-chosen` go.
   - The keyboard tests in `test/` move to the new names.
   - Nothing the user sees changes.
3. **Selected.**
   - The element: an event on activation, a `selected` input, and every atom of the datum marked.
   - A control on the bench's playground, to try it.
   - The reference gets a Proposed section for it.
4. **The marks.** Every shape on the Marks page:
   - takes the set;
   - drops Focus as a styling variant in favour of the focus layer;
   - maps the rug's Active and the row tick's Chosen to Highlighted;
   - moves `Mass` to its parent.
   - The painters write the same attributes.
5. **The chrome atoms.** Legend name and value, Swatch, the table and row cells, and the row's own states.
6. **Audit and snapshot.**
   - Run the Figma and code diff again.
   - Then take the snapshot in Figma, named after the PR, as the baseline for the next sync.

## 8. Settled when the plan was built

These were open, and were settled on October 15 so the build could go on. Each can still be changed.

- **One selection at a time.** Activating a selected datum again clears it.
- **Escape lets go of Hover and Focus only.** Selected outlives it, as it outlives a re-render.
- **The look of Active, Selected and Highlighted** where none is drawn yet is design's to set. Until then each state is present and looks the same as Default; the looks code already draws are kept. Selected has a first look in code since November 30, for design to judge (section 9).

## 9. What building it found

Steps 1–5 were built on October 15: #32 (Plot label and its parents), #33 (the states in code), #34 (Selected), and this, the marks and the chrome atoms in Figma, with the audit of step 6.

**The audit.** I checked the atom sets against section 3.
- **Complete, 22 of 24.** Each has Interaction × Selected × Emphasis and a `Focus` boolean, crossed with what it keeps: 18 variants, or 72 for _Rule (Orientation × Dash) and Swatch (Size × Shape), and 108 for Table / Cell. Rest, Receded, Chosen and the rug's Active are gone.
- **_Legend value has 2 of 18, and Cell has 40 of 108.** Adding the missing variants needs Ans Mono, which the remote agent can't load. Both are annotated in Figma, to be finished by hand.
- **Cell still has `Anchor`.** Rule 2 puts that in its parent, the table row. It is left for a later pass.

**In code, steps 4 and 5 needed nothing more.** The relay of #33 already writes the states on every mark, rug tick and legend entry, and #34 writes Selected. Two gaps remain:
- the table the view offers in place of the plot takes no states;
- a holder of things that are no rows (a grid's cells, a treemap's boxes) is selected by its own key, not by the row's. Closed November 24: a selection is a filter (reference, Decided 49 and section 13), so every atom is marked by the rows it stands for, a cell and a box among them, and `selected` takes a filter where it took a key. Several may now be selected, by a modifier (Decided 50), where this plan had one at a time.

**Where the plan did not hold up in Figma.**
- **Focus sits on top of a stroked shape, not underneath.** An arc, a region or a hex draws its gap as a stroke in the background colour, which would hide a layer underneath. On top, the focus layer has no fill, so it draws only the ring, as code's `FOCUS.stroke` does. Rule 6 holds for boxes. For these shapes it reads "a focus stroke along the path, drawn over it".
- **The focus layer took the atom's opacity.** In Figma a Dimmed atom's focus was dimmed too, and so was a rug tick at rest. **Decided October 15:** the focus ring is drawn at full strength everywhere, as code draws it. A variant's opacity sits on its shape's layers, never on the variant itself, so the Focus layer is never dimmed.
- **_Path shape gets its path through a slot.** Its focus stroke is a second slot, `Focus path`, which each parent fills with a stroked copy of the path: Line, Area, Rule. A new parent has to fill it too.
- **Mass was already on the parents.** Line, Dot and Tick / Row set it as an opacity override, which is rule 3. Nothing changed there.
- **_Row state was not folded into a row.** Most of its instances sit straight in view frames, so it took the set as its own atom.
- **Parents that have to gain a nested label can't be built remotely.** Rule (35:544) and Link / Column (39:475) still need their Plot labels. Paint × End will be drawn there, so for now it is still missing. The labels placed straight into views still need swapping for Line ends and Point labels. All are annotated.
- **The underline of a highlighted label was never in Figma.** It still has to be drawn by hand.

**A look for Selected, November 30.** Built in code alone, on the branch `selected-look`, for design to judge by eye (reference, section 13 and Decided 77). A selected atom is framed in the label's colour, at a width of its own. Figma has none of it. Against this plan:
- **Emphasis is not inferred.** Nothing is set back for not being selected, and a test holds that no rule is for an atom without the state. The bench's board still lends the rest standing back, as the page's own doing.
- **Selected travels with the datum,** and is drawn on the mark, the row and the legend's swatch. A name, a value and a label at a line's end are marked and look as they did. A series' line and an area are marked and have no look yet.
- **Rule 6 holds for a box and not for a shape,** as it did in Figma for focus alone (below). Round a bar or a dot the focus outline stands clear of the frame, and in a row it keeps the edge while the frame steps in. An arc and a region have one edge, so a selected one under the keys wears focus's colour at the width of both, and its frame is not seen until the keys move on.
- **A holder's own focus outline lies over the frames at its edge** while it has the keyboard: a band's segments at their top and foot, and a grid's outer cells.

**A series' key is chosen, December 4** (reference, Decided 88). A legend's entry for a series, and the name at a line's end, had Selected and Highlighted relayed onto them and could not be held. They now take Interaction and Focus as a point does, from the pointer and from a tab stop of their own, and holding one relays Highlighted onto every atom of its series and Dimmed onto the rest of the plot.
- **No look was added.** The pointer's entry is underlined, which is Highlighted's look, since its series is brought out with it. Focus is the shared outline, round the entry and inside its holder. Figma's _Legend name and Plot label have the states already, so there is nothing new to draw there; the underline is still owed by hand, as above.
- **Disabled is still out.** Nothing is turned off by a legend yet (reference, Open 25).
- **An entry for a metric takes no state from this,** and neither does the one line that stands in for a list's legend.

**One look for what is held, December 7** (reference, Decided 89; David, on PR 54). Hover had two looks: a hairline round the mark where a row was held, and the rest Dimmed where a series was. So a donut's legend outlined its slice and a plot's legend dimmed the other lines. Now whatever holds a datum, the pointer or the keys, on a mark or on its key, relays Highlighted onto its marks and Dimmed onto every other mark, in every layout and custom mark, and the hairline is gone.
- **Emphasis is still relayed, never inferred.** One function reads every mark against the held row and series (`#relay` in `keys.ts`), and a holder of its own things does the same among them (`chooseItem`). A custom mark's painter writes no look for Hover.
- **For Figma:** Interaction = Hover on a mark now looks as Default, and its neighbours are Emphasis = Dimmed. The hairline variants are out of step until they are redrawn. This was not synced.
- **Left as they were:** a row's tint, and the ring on a place with no paint.

**A drag for a run, December 4.** Built in code alone, for David to judge (reference, section 13 and Open 9). It is version 4's drag to zoom, said as a selection: a mouse dragged along a plot whose x is a time or a number proposes the run it crossed on `ua-select`, and a host that zooms puts the run in its query. Against this plan:
- **The band of a drag is chrome and no state.** It is one box over the plot, in the pointer's look (`HOVER` in `tokens.ts`): its hairline, about the run. No atom under it is written to: the gap review had already called version 4's zoom selection chrome. No token is new. Version 4 has two for it, a fill and a stroke.
- **It has no fill.** The pointer's tint (`color-hover`) was tried over the run. It is made to lie behind a row's words, and the bench's theme has it nearly opaque, so over marks it washed the run out, which reads as set back. A fill for a dragged run would be a token of its own, as version 4 has, and that is David's to add.
- **It was first drawn with Selected's frame, and a test turned that down.** A rule that reads the frame's width asks for the state (`test/dom-tokens.test.ts`), so that a view with nothing selected is as it was, and during a drag nothing is selected yet. The pointer's look is the true one: the frame comes when the host marks the run.
- **Active is still without a look.** The points a drag has crossed are not pressed, and are not marked so.
- **Figma has none of it,** as it has none of Selected's look.

**What David's look at it found, December 7.** The drag's box ran from the edge of one point's share of the plot to the edge of another's, half way to each neighbour, while the crosshair stood at the point itself: the two lined up with nothing, and the box seemed to start before the place that was pressed. A single selected day was a box about its share with the crosshair down its middle, which read as a bar. Both are now read off the one place a point has, where its value stands along x:
- **A selected point of a line is a line there,** in the frame's width, and a selected run is one frame from the first point's line to the last one's.
- **A drag runs from the rule at the point it began on to the rule at the point it has reached,** so the frame a host marks is where the drag's box was.
- **Bars keep their own edges.** A bar has a width, so a drag along bars is from the first bar's edge to the last one's, and selected bars are each framed as they were.
- **A selected point that is also pointed at shows one line,** since the pointer's hairline and the frame are both in the label's colour at the one place. Under the keys the line is focus's.

**Figma brought in step, December 7.** The first sync since October 15, on a branch of the Figma file for David to review, against `master` at #62. What it found:
- **The variables followed the tokens.** Seventeen values had moved and three variables were new: `color/qual-chartreuse/400`, `radius/xs-sm` and `charts/stroke-width/selected`. The Tooltip set was bound already, so it turned over with its variables and took its corners from them.
- **Hover, Selected and Dimmed are drawn on the sixteen mark shapes.** Hover looks as Default (Decided 89). Selected is framed as code frames it: outside a bar, a dot and a unit's glyph, inside a cell, a segment and a treemap's box, and as the edge of an arc, a ribbon, a region and a tile. A bar in a row, a path and a tick have no frame of their own, as in code. Swatch and _Row state have Selected's frame too.
- **Dimmed is on the variant itself in five sets,** and that is against the rule of October 15, which keeps a variant's opacity on its shape's layers so that focus is never dimmed. _Band segment shape, _Box shape, _Cell shape, _Unit shape and _Unit cell shape have their fill on the variant and no shape layer, and most of their instances override that fill, so nothing else would have shown. A shape layer in each, added by hand, would put it right.
- **A dimmed rug tick and a dimmed tick of a mass are at a plain 25%,** half of their own half: Figma cannot bind the product of two variables.
- **Two parts are new on the Chart Chrome page:** `Plot selection` (Kind = Drag, Point, Run), for the drag's box and what a host marks along a plot, and `Point note` (Place = Over, Under), a dot at a value with its note in the label face.
- **Legend entry gained a Focus switch,** since an entry is a tab stop (Decided 88). Its other states are on the atoms it holds, as they were.
- **The example cards that were captioned Hover show a held mark among dimmed ones,** all 26 of them, on the branch of David's review: a copy of the mark at either side, the other half of the ring for an arc, a second ribbon under a link, the next segment of a band and the next box of a treemap. A region, a tile and a cell's dot have their paint outside their shape, so their dimmed copies are set back by opacity on the copy.
- **Left for a hand:** Cell still has 40 of its 108 variants. `charts/stroke-width/reference` is a variable in Figma that no token in code matches.
- **Not in Figma:** the colours of a view with no theme (#55) are fallbacks in the element and no token, and Figma draws the themed view. The 150 ms ease of Dimmed is not drawn.
- **David's review of the variables found three faults in the tokens themselves,** and they are mended in code and in Figma alike (reference, Decided 90): a success text that changed ramp between light and dark, a readout whose words and surfaces borrowed the page's background and ink, and radii in px. In Figma a radius stays in px, on a rem of 16px.

**Not yet done.** The snapshot in Figma that step 6 ends with. A remote agent cannot save a named version, so it is David's to take, once the Figma branch is merged, named after #62: the baseline for the next sync.
