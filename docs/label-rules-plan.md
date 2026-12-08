# Labels: one set of rules

As of December 8, 2026. **Status: built on a branch for David to judge; nothing here is decided.** It answers David's note of December 8 on PR 69: a label is not given up for being long or for standing near an edge. It responds to its space as everything else does: it is cut, with its whole words on a tooltip, and where even that has no room it becomes a small marker. It goes only as a last resort. The rules must be universal enough to say what a label near an edge does, and where they do not, they are to be improved.

When David decides, the rules go into the reference as a Decided entry in section 19, and this plan moves to `docs/archive/`. It would settle Open 5 ("label collision: build or source") in part: build, by these rules.

## 1. What there was

Every label in or about the marks was already one atom (`packages/dom/src/chrome/label.ts`), but how each gave way was its own layout's, written seven ways:

| Label | Where | What it did where its room was short |
|---|---|---|
| A plot's x labels | `chrome/axes.ts`, `thinAxis` | Given up where two would meet, the ranked first and the ends last. One near the edge ran off the view and was cut by whatever held it ("2015" read "201"). PR 69 made it given up there too, which David turned over. |
| A grid's x and y labels | `layouts/matrix.ts` | Given up where two would meet, and given up where one ran past the far edge (`inside`). |
| A plot's y labels | fit rule `y-ticks` | Thinned to a count of 2 by a rule on a short plot. Never cut. |
| The names at the line ends | `layouts/cartesian.ts`, `apart` | Cut at 14 characters. Moved to stand a line apart, and given up, the lowest first, where the column had no room for a line. |
| A point's label and a note | `layouts/points.ts`, `declutter` | Cut at 14 characters, a note at 24 or 45% of the plot. Nudged inside the plot, and a note under its point at the top. Of two that would meet, the one of lower rank given up. |
| A reference line's words | `layouts/cartesian.ts` | Nothing: a long one ran past the plot. |
| Names round a circle's rim | `layouts/radial.ts`, `declutter` | Thinned to about four by a fit rule; given up where two would meet, and given up where one ran past the view. |
| A Sankey's node names | `packages/flow`, `declutter` | Cut at 45% of the part; given up where two in a column would meet. |
| A treemap's box names | `packages/partition` | Given up where the box was narrower or shorter than the name. |
| Legend entries | `chrome/legend.ts` | Cut with an ellipsis; the legend has its own ladder of forms (Decided 66). |
| A list's names and headers | `layouts/rows.ts` | Cut with an ellipsis; columns given up from the last (Open 19). |
| The number | `view.ts`, fit rules | Its own ladder: shorter forms, a smaller face, then the sentence (Decided 79). |

A label cut by an ellipsis said its whole words nowhere on the view itself, unless pointing at the datum it named showed them in the readout.

## 2. The rules

One set, in `packages/core/src/labels.ts`, read by every layout's measured pass and by any surface that measures its labels.

**What a label says decides how far it gives way.** Each label node now says it, as `says` in the scene:

| `says` | What it is | Steps it may take |
|---|---|---|
| `tick` | One of a sample along an ordered axis: a scale's round numbers, the first, middle and last of a run of days, a bin's edges, any value of a time or number dimension | Whole, moved, given up |
| `name` | The one place something is named: a category, a series at its line's end, a place round a circle, a Sankey node, a treemap box, a note, a reference line's words | Whole, moved, cut, marked, given up |
| `value` | A figure said on its mark, which stands in for it and whose readout says it | Whole, moved, given up |

What makes a tick a tick is the axis, not the label: the values of a time or a number dimension run in order, so the labels kept say where the rest are, and pointing at a mark says its own exactly. A category's names do not: no other label says the one given up. So a category is cut and marked before it is thinned, and thinned only by the rule for a crowded line below.

**The steps, in order.** A label goes no further down than its room makes it.

1. **Whole,** at its own place.
2. **Moved,** inward from an edge, or aside from a neighbour, as far as the room needs and never off its point: its box always stands over the point it is set at. Its room is the view, not its part: a label under a plot may use the room under the axis beside it, and never runs past the view, where whatever holds it may clip.
3. **Cut,** along its line, with an ellipsis, to its share of the room. Where two names meet, each has at least half the room between their points, and whatever the other does not need. A name is never cut under its first three characters (`LABEL_LEAST`).
4. **Marked,** where not even those fit: an ellipsis alone, in the label's face and paint, at its place. It is the same atom, so it has every state the label has. A name that is marked gives the rest of its room back, and its neighbours are settled again with it.
5. **Given up,** only where its marker has no room either, the ranked first.

**A crowded line keeps as many names read as it can.** A marker stands in for a name only where it costs no other name. Where an even sample of a line's names, whole, as ticks are sampled, would keep more of them read than marking does, the sample stands: 24 hours under a heatmap at 346 px are every third hour, whole, and not 23 markers and one name. Where any marker would be given up, the line is sampled too, since markers in some places and none in others say nothing of the names between. So a line of names is read and marked, or sampled, never marked in patches. A set of names that stand free (round a rim, over points) and a stack are marked all or none in the same way. Where marking and a sample keep as many read, marking stands, since it says that every name is there.

**A figure is never cut.** A cut figure reads as another one: "201…" is no year, and "1,2…" no count. A name with no letter in it is whole, moved or marked. A tick and a value are whole or gone.

**Across its line a label is not cut.** Where labels stand one over another (the line ends, a Sankey's column, a grid's y names), a label is a line tall whatever it says: it is whole, moved a line apart, or marked, whose dots take less of the stack.

**Cut or marked, it is still said whole.** Where the pointer is over a label cut short, by these rules or by its parent's own cut (a legend entry, a list's name), its whole words are on a tooltip chip over it (`bindWhole`). Wherever it names a datum, the readout and the table say it whole as before.

**And it says why.** `UaView.explain()` reports, for each part, how many labels were moved, cut, marked and given up, and why. The bench's capture counts them.

### So, the label near the edge

A band's name centred under the last bar would run past the view. It is moved inward, still over its bar. Where moving it would meet its neighbour, the two share the room between them and each is cut to its share. Where its share is under three characters, it is marked. Nothing is given up while a marker has room.

## 3. What was built

- `packages/core/src/labels.ts`: `LABEL_STEPS`, `LABEL_LEAST`, `cuttable`, `settle` (a line), `stack` (a stack), and `thin` and `apart` moved from the element. `test/labels.test.ts` holds them.
- `says` on a label's node, in the scene and its schema (`scene/0`), on every axis, line end, point label, note, reference label, rim, Sankey and treemap name.
- `packages/dom/src/chrome/label.ts`: `settleLine`, `settleStack`, `settleFree` write what core settles (`data-label`, `--uav-shift`, `--uav-cut`, `data-thin`), the marker's look, and `bindWhole`.
- Every layout that measured its labels now settles them by these rules: a plot's and a grid's axes, the line ends, the point labels and notes, the rim, a Sankey's columns and a treemap's boxes. A reference line's words are cut to the plot.

## 4. For David's eye

- **The marker.** Built: an ellipsis, "…", in the label's own face and paint. It says "words were here", which a reader knows already, and needs no new token or glyph. The alternative is a small dot in the label's paint: quieter, but under a bar or beside a dot it reads as a mark of the data.
- **Category names under narrow bars are cut or marked before they are thinned.** Before, every other name was given up whole. Now every bar keeps its name, cut to its band, or a marker under it, unless an even sample keeps more names read (section 2). That is what the rules say, and it is the largest change in the capture. The alternative keeps thinning for a category on an axis always, and leaves the marker to labels with no mark beneath them; it would say that a bar is its own marker.
- **Where marking and a sample tie, marking stands.** A heatmap's seven weekdays on a short plot read "… Tue … Thu Fri … Sun" where master read "Tue Thu Sun", and a sample would read "Mon Wed Fri Sun". The alternative is to sample on a tie, which reads more evenly and says less of the rows between.
- **Markers round a rim.** The rose keeps about four hours by its fit rule, and the names its rim has no room for are marked beside them ("… 12am …"). The alternative leaves a rim's ranked names out with no marker, as before, since its fit rule already chose a sample.
- **Three characters** as the least cut. Two reads as a code; four keeps fewer names.
- **The tooltip for a cut label** is the crosshair's chip, on pointer only. Touch and the keyboard reach the datum's readout, which names it whole, but a reference line's words and a cut legend entry have no keyboard way to their whole words yet.

## 5. What the capture found

Against master's capture of December 8 (2,784 frames), 215 frames moved, in 21 samples, and the bench's check has 130 new findings and 6 gone. Every new one is a label cut short or marked where master gave it up whole (an `ellipsis` finding: names under the circles, correlogram, highlight, adjacency, box, errors, tinted, pareto, marimekko and grouped plots, a heatmap's and a calendar's weekdays, the rose's rim, a Sankey's last node and a treemap's boxes). The 6 gone are the treemap's own: a box's name ran up to 22 px past its box on master. Pictures before and after are in the project's files, under `label-rules/`.

## 6. Not done here

- A surface with no browser can settle labels it has measured, but core does not reckon a label's width from its text yet, as it does the number's: `explain` with no browser says nothing of labels. That is Open 19's last item, a label thinned or cut where it would meet.
- A list's names and a legend's entries keep their parents' own cuts; they gain the tooltip and nothing else. A list's value columns are values, and are given up whole (Open 19).
- The number keeps its own ladder (Decided 79), which already is these rules written for it.
- The Figma `Plot label` set has no Cut or Marked form yet.
