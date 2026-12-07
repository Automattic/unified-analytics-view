# An accessibility audit of `<ua-view>`

Taken on December 4, 2026, against WCAG 2.1 at level AA, on `master` after PR 49. The reference says what a view owes (section 14); this is what was found when that was checked.

**What this is not.** No one listened to a view with a screen reader. Everything below was read from the page a browser builds, and what a screen reader says of that page is still owed: `docs/screen-reader-pass.md` says how. The findings that pass can change are marked "to be heard".

## How it was done

- **Where.** The bench's playground, every sample in its picker: 89 views, in the light and the dark theme, in headless Chromium. No other browser was tried.
- **By rule.** axe-core 4.14.1 ran on each view, with the rules for WCAG 2.0 and 2.1 at A and AA and its best practices. It ran from outside the repository, so nothing was added to a package. A second run was of the table, on six views.
- **By the keys.** Each view was reached with Tab and driven with the arrows, Enter and Escape. At each step the script read where focus was, which option was the active one, its name, whether it was said to be selected, and the outline drawn.
- **By colour.** Every colour token was resolved in each theme and its contrast taken against the background, and against the fills text is set on.
- **By the reader's settings.** Ten views were drawn under forced colours, light and dark, at rest and with focus and a selection. Thirteen were watched for anything that moves, with reduced motion asked for and without.

## What holds

| WCAG | What was checked | Found |
|---|---|---|
| 1.1.1, 1.3.1 | A view is a figure, named by its title and described by its sentence. A spec's own description comes first | Holds on all 89. A facet is a group of figures |
| 1.3.1 | The table: a caption, a header to each column and each row, the total in the foot | Holds, but for one empty header (fixed, below) |
| 1.4.1 | Colour is not the only cue | A name stands by every series. Patterns show under forced colours, as Decided 76 says |
| 1.4.3 | Text against the background | Every text token is at 4.86 to 1 or better in both themes. Text set on a fill is another matter (below) |
| 1.4.4, 1.4.10 | Text that grows, and a narrow page | Sizes are in em and a view gives way by its fit rules. Not measured further here |
| 1.4.11 | Marks and the focus outline against the background | Each series colour is at 3 to 1 or better in both themes. The focus colour is at 5.0 to 1 in light and 7.5 to 1 in dark |
| 2.1.1, 2.1.2 | The keyboard | A view with marks is one tab stop, and Tab leaves it. The arrows step, Enter proposes a selection, Escape lets go and stays in the view. A facet is a stop for each of its views |
| 2.3.3, and motion | Reduced motion | With reduced motion asked for, nothing in any of the thirteen views moved, on first paint or on new data |
| 2.4.7 | Focus can be seen | On arriving, the holder is outlined. After an arrow, the mark is: an outline, a rule at a point of a line, or the shape's own edge. A map draws it round its plot |
| 4.1.2 | Name, role and state | A plot is a listbox, a grid of cells a grid, a treemap a tree. Every option has a name, and axe found none without one |
| 4.1.3 | A change of data is said | The sentence is written to a polite live region when it changes. To be heard |

axe reported one rule against the views as they stand that is no fault. It says a list's row does not have its visible words in its name (2.5.3). The row shows "/pricing" and "2,960", and its name is "/pricing: Page views 2,960": both are there, in order, with the metric's label between them.

## Fixed in this change

Each has a test that failed first, in `test/dom-a11y.test.ts`, and was then checked in a browser. The bench's capture did not move: 0 of 2,720 frames, and its check has 0 new and 0 gone against `master`.

1. **A number in dots could not be read under forced colours** (1.4.3). The number's dots give way to its words there. Two things stood in the way. In the middle of a circle the rule that takes the dots away lost to the rule that sets them, so the dots stayed, every cell lit and unlit in one colour. And beside a plot the screen of unlit cells stayed behind the words, a tint drawn whole. Both go.
2. **A series selected at a point was not said** (4.1.2, and the reference's "what is selected is said"). A point of several series is one option, and an option is selected only when all of it is. So a single bar of a stack, framed on the screen, was said to be not selected, and so was every point of a whole series. The point's name now ends with the series selected there: "Sep 8: Visitors 416 (…); selected: Desktop". While a series is chosen in the point its name is that series' own, and ends the same way where that series is selected. The words are a new entry in `WORDS`, `selectedOf`. To be heard.
   - Two older faults in the same names went with it. A point kept the name of a series chosen in it after it was let go, and the measured pass took that name away while the series was still chosen.
   - A point that is not on show is no option, and no longer carries a name that would bring it back to a screen reader.
3. **A table too wide for its box could not be scrolled by the keys** (2.1.1). The heatmap's table is one. The figure is now a tab stop for as long as its table scrolls, wears the focus outline then, and is no stop otherwise. A stop the keyboard is on is kept until focus leaves it, so new data that fits does not put a reader back at the top of the page. With it, axe finds nothing against the table.
4. **A treemap's table had a heading with nothing in it** (1.3.1). The foot's blank cell under the second dimension was a row header. It is a plain cell, as it is in every other table.

## For David's eye

None of these is settled here. Each is a look, a change to the keyboard model, or a choice between two things a reader would notice.

### Looks

1. **Text set on a fill is short of 4.5 to 1** (1.4.3). axe found it on the treemap and on the correlation grid's highlighted cells, in both themes.
   - A name on a series' fill: 3.0 to 1 on series 1 in light, 3.0 to 1 on series 4 in dark.
   - A name in a series' text colour on its tint: 3.7 to 1 for series 2, 3, 5 and 6 in light, 4.45 for series 1; 3.7 for series 4 and 5 in dark.
   - Numbers on a highlighted cell: 3.2 to 1.
   - *Recommended:* choose the ink on a fill by the fill, the label's colour or its inverse, whichever is further from it, and darken each `-text` step until it holds on its own tint. That moves the palette. *The other way:* keep the palette and set no words on a fill, which costs the treemap its names in the boxes.
2. **The pale end of a ramp is close to the background** (1.4.11): 1.25 to 1 in light, 1.8 to 1 in dark. A cell there is told by its place and its neighbours, and its value is in the readout and the table, so this may stand. *Recommended:* leave it, and say so in the reference. *The other way:* a hairline round each cell.
3. **The arrow beside a change moves for ever** (2.2.2, level A). It beats once every nine seconds, without end, and nothing on the page stops it short of the system's reduced-motion setting. Nothing else in a view repeats. *Recommended:* let it beat a few times after it is drawn and then stand. *The other way:* keep it, on the reading that the system's setting is the way to stop it.
4. **The smallest text is 8px** in the theme, the tick face on Ans Mono's grid. WCAG sets no least size and the text grows with the view, so this is no failure, but it is the first thing a reader with low vision meets.

### The keyboard and the pointer

5. **No Home, End or page keys.** A plot of 28 days is 27 presses from end to end, and a week of hours 23. The listbox pattern has Home and End, and version 4's model has neither. *Recommended:* add Home and End, which take nothing from version 4. It is a change to the keyboard model, so it is yours.
6. **Every view says it can be selected.** Each listbox is `aria-multiselectable`, and each option says "not selected", whether or not a host keeps a selection. A reader hears it on every point of every chart. *Recommended:* say it only once a host has set `selected` or listens for `ua-select`, which needs a way for a host to say which. *The other way:* leave it, as the cost of a view that never knows its host. To be heard first.
7. **A definition is on hover alone.** A column header with a definition is underlined with dots and says it in a `title`, as the number's note does. A keyboard and a touch cannot reach a `title`. The sentence says the number's note, and nothing says a column's. *Recommended:* say a column's definition in the table's header, and show it on focus as the readout is shown.
8. **The readout cannot be pointed at** (1.4.13). It goes when the pointer leaves its mark, so a reader who enlarges the screen cannot move onto it to read it. Escape does take it away, and it stays while the mark is held. *Recommended:* note it and leave it: the same words are the option's name and the table's row.
9. **Small targets.** WCAG 2.1 asks nothing at AA. Version 2.2 asks 24px (2.5.8), and a scatter's dots are 6px, a bubble's least 9px, a map's smallest region 11px, and a day of a 28-day plot 11px wide. *Recommended:* in a plot of points, choose the point nearest the pointer, as the arrows already do.

### To be heard before anything is changed

10. **Loading** is a status with a name and nothing in it, shown by unhiding it. Whether that is said depends on the screen reader. Writing "Loading" into the live region would be said every time, and a page of twenty views would say it twenty times.
11. **The live region keeps its sentence.** After the first change of data the sentence is in the page twice, in the description and in the live region, and a reader browsing may meet both.
12. **The name of the option in focus changes** when a series is chosen in it, and now when a selection changes. `keys.ts` already notes that nobody has checked whether that is said.

## What was not tested

- Any screen reader, and any browser but Chromium.
- Text spacing (1.4.12): a page's own override does not reach into a shadow root, so it needs a hand.
- A view in a language other than English, a page that reads from the right, and a host's own theme.
- The Spacefast drawer, which is the host's to audit with the view in it.
