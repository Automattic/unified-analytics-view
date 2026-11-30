# A pass with a screen reader

What to do, and what should be heard, on six samples. The reference says what a view owes a reader who cannot see it (section 14); nothing in the test run can listen, so this is done by a person. It was written on November 30, 2026 and has not been run.

## Before you start

- `pnpm bench`, then open `playground.html#sample=<name>` for each sample below.
- VoiceOver with Safari first. NVDA with Firefox if there is a Windows machine to hand: the two differ most in how they read a listbox.
- The table is the element's `table` attribute. In the console: `document.querySelector('ua-view').toggleAttribute('table')`.
- Write down what was said, word for word, where it differs from what is expected here. A fault is as often a thing said twice as a thing not said.

## What every view owes

1. **Arriving at it.** The view is one figure. Its title is read, and after it the sentence the view says of its data (its description). Where the spec has a `description` of its own, that comes first.
2. **One tab stop.** Tab reaches the marks once and Tab again leaves them. Nothing is chosen on arriving: the reader hears that there is a list, or a grid, and how many it holds.
3. **Arrows step through the data.** Each stop says the value of the dimension, then each metric of the query with its unit, then the period before where the query compares, then any companion the spec reads out. It says them once.
4. **Enter or Space activates** what is held, and it is then said to be selected. Escape lets go of what is held, and only then: a second Escape is the page's.
5. **When the data changes,** the new sentence is said, politely, without the reader moving. It does not interrupt.
6. **As a table,** it is a table: a caption, a header for each column, a header for each row, and the total in the foot. The numbers are exact there, not shortened.
7. **Loading says "Loading",** and a view that is refused says why, at once.

## The six

| Sample | Do | Should be heard |
|---|---|---|
| `trend` | Tab to the marks, then Right to the last day | A list, and how many it holds. Each day: its date, "Visitors" and a number, "previous period" and a number. The last day, which is unfinished, says "so far". |
| `pages` | Tab, the arrows through the rows, Enter on the third | Each row: the page's path, "Page views" and its number, and the period before where the sample compares. After Enter, that the row is selected. |
| `mix` | Tab, the arrows through the parts | Each channel by name with its share as a per cent. The colours are never the only thing that tells two apart: each has its name. |
| `fan` | Tab, Right three times | "Response time" and its value, then "min", "max", "lower" and "upper", each with "ms". All five, once each. |
| `heatmap` | Tab, then arrows in all four directions | A grid. Each cell: the weekday, the hour, "Visitors" and a number. A cell with nothing says "No data", and is not skipped. |
| `live` | Leave it for a minute | The number, and that it is of right now. When it changes, the new sentence, once, without stealing the place. |

Then, on `pages` and on `stacked`, turn the table on and read it by row and by column.

## What to listen for

- **Said twice.** At a point, the readout chip is drawn beside the mark and its words are the mark's own name. If both are read, that is a fault.
- **A number with no unit,** or with its unit spelled out wrongly ("m s" for "ms").
- **An order that jumps:** the legend read in the middle of the marks, or the axis labels read as if they were data.
- **Silence on a change,** or a change that cuts the reader off.
- **Selected, and not said.** What a host marks through `selected` must be heard, whichever of several are picked.
- **The crosshair.** It is drawn for the eye and should not be read at all.

What is found goes in `docs/focus-plan.md`, under the step it belongs to, with the reader and the browser it was heard in.
