# Design pass 1

Driven by `scripts/gates.mjs` and a first look at the landing page at 1440 and 390 pixels.

| Found | Change |
|---|---|
| The ANSWERED stamps sat on top of the amounts in the hero art | Moved the stamps into the empty space between name and amount |
| An ordered list on the landing page held animated wrappers instead of list items, so assistive technology read it wrongly | The list item is now the outermost element and the animation sits inside it |
| A scrollable code block on the judge page could not be reached by keyboard | Code blocks are focusable |
| The findings page scrolled sideways by 15 px at 360 px wide | Long text wraps inside the page, tables keep their own scroll |
| Transaction links in the proof table were smaller than the 24 px target size in WCAG 2.2 | Links in tables have a 24 px minimum target |
| Counters showed an en dash while loading, which breaks the house style | An ellipsis |
