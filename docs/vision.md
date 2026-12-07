# The vision

`<ua-view>` is one component for showing any data wherever data needs showing.

An author, human or agent, tells the view what the data is and how it maps to visual marks. The resulting chart is built from those primitive marks that are designed to combine harmoniously. A custom chart is as easy to write as a common one because both are expressed with the same primitive marks, not picked from a fixed list of chart types. This makes the system extremely flexible and lets it scale and evolve into the future.

The view component is strictly intrinsically designed; the rendered chart's size, theme and visual design come from the context it's rendered in. This means the same view is rendered responsively in a dashboard, a sentence, a widget or an overlay without the need for variants or breakpoints.

The browser is its first home but not its only one. What a view is, and its responsive behaviour, are described as data that any surface can read. This makes it possible for the same component to visualise data across any surface or runtime a user might be interacting with.

It is light and self-sufficient: no framework, and as few dependencies as possible.

It aims to do most things exceptionally well, but not necessarily everything. Hitting the edge of its capability is a reason to consider extending it with a custom mark or to consider another tool, not a reason to bend the grammar.
