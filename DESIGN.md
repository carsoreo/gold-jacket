---
name: The Boys Hall of Fame
description: League history set on a freshly lined football field.
colors:
  endzone-green: "#0f2a18"
  turf-green: "#1e4d2b"
  turf-hover: "#245a33"
  chalk: "#f4f4ee"
  chalk-soft: "#c9d6cb"
  chalk-faint: "#a3b9a7"
  chalk-line: "rgba(244, 244, 238, .22)"
  flag-yellow: "#e8c547"
typography:
  display:
    fontFamily: "Saira Stencil One, sans-serif"
    fontSize: "clamp(60px, 15vw, 96px)"
    fontWeight: 400
    lineHeight: 0.88
    letterSpacing: "-0.01em"
  marker:
    fontFamily: "Saira Stencil One, sans-serif"
    fontSize: "clamp(32px, 9vw, 44px)"
    fontWeight: 400
    lineHeight: 1
  headline:
    fontFamily: "Saira Condensed, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    letterSpacing: "0.12em"
  title:
    fontFamily: "Saira Condensed, sans-serif"
    fontSize: "16px"
    fontWeight: 800
    letterSpacing: "0.12em"
  body:
    fontFamily: "Source Sans 3, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  label:
    fontFamily: "Saira Condensed, sans-serif"
    fontSize: "13px"
    fontWeight: 800
    letterSpacing: "0.12em"
rounded:
  sm: "2px"
spacing:
  gutter: "clamp(16px, 4vw, 32px)"
  section: "48px"
  row: "9px"
components:
  tab:
    textColor: "{colors.chalk-soft}"
    typography: "{typography.title}"
    padding: "14px 0 12px"
  tab-active:
    textColor: "{colors.chalk}"
  flag:
    backgroundColor: "{colors.flag-yellow}"
    textColor: "{colors.endzone-green}"
    rounded: "{rounded.sm}"
    padding: "1px 5px"
  select:
    backgroundColor: "{colors.endzone-green}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.sm}"
    padding: "8px 36px 8px 12px"
  playoff-tag:
    backgroundColor: "{colors.chalk-soft}"
    textColor: "{colors.endzone-green}"
    rounded: "{rounded.sm}"
    padding: "0 5px"
---

# Design System: The Boys Hall of Fame

## Overview

**Creative North Star: "The Chalked Gridiron"**

The site is a football field. A painted end zone carries the league name in stencil caps, and chalk yard lines rule every section, table and list. Champions stand as yard markers, one chalk line per season, so the field's length counts the league's age. Everything sits on flat turf. There is no texture, gradient, glow or card: the field is drawn only in paint and chalk.

Reading stays calm inside the frame. Tables and record lists are set in one readable sans with tabular figures. Rank comes from weight, case and a single yellow flag, not from size jumps. The yellow is the referee's flag: it marks the one number that matters in a block and the place you are standing in the navigation.

It refuses both the dark stats dashboard with gold accents and the white card grid of a sports app.

**Key Characteristics:**
- Four flat inks: end-zone green, turf green, chalk and flag yellow.
- Stencil display type for the league name, yard markers and rank numerals.
- Chalk rules (2px) under headers and above blocks, faint chalk lines (1px) between rows.
- One yellow flag per block.
- Phone-first: wide tables scroll inside themselves with the name column pinned, and a chevron marks any strip with more to the side.
- Motion is paint going down: lines drawn along their length, numbers counted up, rows moving to their new place. Once, then still.

## Colors

A field palette: two greens for ground, chalk for ink, one flag yellow.

### Primary
- **Flag Yellow** (#e8c547): the single most important number in a block (the win-percentage leader, the #1 record value, the champion in the bracket), champion names on yard markers, the text-selection highlight and focus rings. It also marks where you are: the active tab's underline, the matrix record shown in the head to head, and the top rule of a list opened from a link.

### Neutral
- **End-Zone Green** (#0f2a18): masthead, footer, the page behind them, select fields, the empty diagonal of the rivalry matrix, and ink on yellow.
- **Turf Green** (#1e4d2b): the page ground and the background behind pinned table columns.
- **Turf Hover** (#245a33): the row under the pointer, and the row and column in the matrix.
- **Chalk** (#f4f4ee): primary text, the masthead lettering, and 2px rules under headers, above record blocks and around yard markers.
- **Soft Chalk** (#c9d6cb): secondary text, labels, notes and the playoff tag.
- **Faint Chalk** (#a3b9a7): losing scores and the in-progress season marker. Kept at at least 4.5:1 on turf.
- **Chalk Line** (rgba(244, 244, 238, .22)): 1px dividers between table rows and list items.

### Named Rules
**The One Flag Rule.** Each table, record list or award block carries at most one yellow flag. When two things are flagged, neither is.

**The Four Inks Rule.** No color outside the four inks and their chalk tints. Wins and losses are told apart by chalk weight (bold chalk versus faint chalk), never by red and green.

## Typography

**Display Font:** Saira Stencil One (sans-serif fallback)
**Body Font:** Source Sans 3 (sans-serif fallback)
**Label Font:** Saira Condensed (sans-serif fallback)

**Character:** Painted field stencils for anything that would be on the turf. Condensed caps are the press-box signage, and a plain humanist sans does the reading.

### Hierarchy
- **Display** (Stencil 400, clamp(60px, 15vw, 96px), 0.88): the league name in the end zone, uppercase. It shrinks to fit the longest word, so no word is split.
- **Marker** (Stencil 400, clamp(32px, 9vw, 44px) under 480px, 44px above): yard-marker years. The rivalry score uses Stencil at clamp(64px, 18vw, 112px).
- **Headline** (Condensed 800, 22px, 0.12em, uppercase): section headings, with 48px above and 12px below.
- **Title** (Condensed 800, 15–16px, 0.12–0.14em, uppercase): record-list titles and tabs.
- **Body** (Source Sans 3, 15px, 1.5, tabular figures): tables, lists, notes up to 62ch.
- **Label** (Condensed 800, 13px, 0.12em, uppercase): table headers, award terms, the subline.

### Named Rules
**The One Size Table Rule.** Inside a table every cell is the same size. Names are bold, losses are faint chalk, and the leader carries the flag. Nothing grows.

**The Whole Pixel Rule.** Row line heights are whole pixels (22px in tables). On a fractional row a pinned cell's chalk line lands a pixel off its neighbours'.

**The Stencil Numeral Rule.** Ranks in record lists are stencil yard numbers (26px, soft chalk), never plain digits or "01/02".

### Font files
The fonts are Latin-subset woff2 files, one per weight, in `site/fonts/` (SIL Open Font License, texts beside them). The build puts them into the page, so it asks no other server for anything. The page draws once they are ready, which keeps the layout from shifting.

## Layout

A single centered column with a 1040px maximum width and a fluid gutter (clamp(16px, 4vw, 32px)). The masthead and tab rail are full-bleed, but their content aligns to the column edge. Sections sit on a 48px rhythm. The record book is an auto-fit grid of 320px-minimum lists with a 40px column gap; awards are a 300px-minimum grid of term and value rows. From 900px wide, the head to head puts the score beside its games, trade records sit beside trade partners, and a single long list splits into two columns, as does the last of an odd number. From 1100px the draft board runs past the column to the right edge, so every pick shows. Wide tables scroll horizontally inside their own container, bleeding to the screen edge, with the first column pinned. The tab rail is sticky and scrolls sideways on phones. Yard markers are a horizontal strip that shows three seasons on a 390px screen.

## Elevation & Depth

Flat. Depth is never shadow: the only layers are the end-zone band against the turf, and the sticky tab rail, pinned columns and scroll chevrons, which take the turf color so content passes under them. There are no box-shadows; a flat turf fill masks the gutter beside a pinned column, and a faint chalk line edges it once the table has scrolled.

### Named Rules
**The Painted Field Rule.** Nothing floats above the field. If an element needs separation, give it a chalk rule, not a shadow.

## Shapes

Square and ruled. Corners are 2px at most (flags, tags, selects). Structure comes from straight chalk lines: 6px chalk borders seal the end zone and footer, 2px lines frame headers, record blocks and yard markers, and the hash rail repeats 2px ticks every 20px under the champions. There are no pills, circles or rounded cards.

## Components

### Scroll chevron
- A chalk chevron on a square of turf, at whichever end of a sideways strip has more (the tab rail and wide tables). Pressing it scrolls most of a screen. It is a pointer shortcut only: tabs have arrow keys, and a table that scrolls takes keyboard focus.

### Tab rail
- **Style:** uppercase condensed caps in soft chalk, on turf, above a 2px chalk baseline.
- **Active:** chalk text, plus a 4px flag-yellow bar that slides to the active tab (0.25s; instant under reduced motion).
- **Mobile:** scrolls sideways with its scrollbar hidden and a chevron at the end with more tabs. The chosen tab moves to the middle.
- **Keyboard:** one tab stop; the arrow keys, Home and End change tabs without animation.

### Yard marker (signature)
- A column with a chalk border on the left (and on the right of the last marker), a stencil year, the champion's name in flag-yellow condensed caps, and the team name in soft chalk. The in-progress season shows its year in faint chalk and "Live" in soft chalk. A hash rail runs beneath the strip. Each marker links to its season.

### Tables
- Header labels sit above a 2px chalk rule, rows are divided by 1px chalk lines, and padding is 9px by 8px. Tables use tabular figures and right-align numbers. The first column is pinned on turf while the table scrolls.

- A column that sorts has a small arrow pair in its heading, and the sorted one a single chalk arrow. On right-aligned columns the arrow comes before the words, so the words sit over the numbers.
- On phones the season standings put the team name under the manager instead of in its own column.

### Record list
- A 2px chalk rule on top and a condensed title, then numbered rows in a three-column grid: a stencil rank, the detail with its season and week in soft chalk below, and the value at the right edge (16px bold). The #1 value carries the flag.
- A faint link icon at the end of the title copies a link to that list.
- Phones show the first five with "Show all 10" underneath.

### Playoff bracket
- One column per round under a 2px rule. A game is two rows, winner in bold chalk and loser in faint chalk, with a faint chalk line between them that runs on to the next round. The champion's name in the final carries the flag. A season whose results don't add up to a bracket shows none.

### Trade
- One block per trade between chalk lines: the date, then each side's manager, grade and what they got. The winner's name is bold chalk and the other side soft chalk.

### Copy link
- Condensed caps with a link icon at the far end of a heading row. When pressed, it reads "Copied" with a check in flag yellow for 1.8 seconds. Without a clipboard, the link appears in a field, selected.

### Flag
- Flag yellow behind end-zone green text, 2px corners, padding of 1px by 5px. One per block.

### Playoff tag
- A small soft-chalk tag reading "Playoffs" in end-zone green condensed caps (11px), set after the week.

### Select
- End-zone green fill, a 2px chalk border, 2px corners, condensed 800 caps and a chalk chevron. Focus shows a 2px flag-yellow outline.

## Motion

Motion shows what changed or where it went. It uses transform and opacity only, never loops, never blocks a press, and plays each entrance once. Content is always visible underneath: an animation eases it in and nothing waits on one finishing.

| What | How | Time |
|---|---|---|
| Goal line, yard lines, hash marks | Painted along their length on the first view, yard lines 50ms apart | 250 to 500ms |
| Rules above lists and callouts | Painted left to right the first time they are on screen | 400ms |
| Callout numbers | Count up once, in a box that keeps its final size | 600ms |
| Tab content | Slides 28px from the side its tab is on | 240ms |
| Re-sorted rows | Glide from the old place to the new one | 320ms |
| Head-to-head score | Numbers rise into place and the leader's is stamped on last | 260ms |
| Bracket rounds | Follow each other, left to right, when the season changes | 260ms, 60ms apart |
| Press | Selects and link buttons scale to 0.97 | 160ms |

- **Easing:** `cubic-bezier(0.23, 1, 0.32, 1)` for things arriving, `cubic-bezier(0.77, 0, 0.175, 1)` for things moving or being painted.
- **Reduced motion:** short fades stay; movement, painting and counting go.

## Do's and Don'ts

### Do:
- **Do** pin every record to its season and week ("2024 · Week 14") right next to the number.
- **Do** mark the single key value of a block with the flag (#e8c547 on #0f2a18).
- **Do** rule sections with chalk lines: 2px chalk under headers, 1px chalk lines between rows.
- **Do** use stencil type for anything painted on the field: the league name, years and rank numerals.
- **Do** theme browser surfaces: yellow selection, yellow focus rings and caret, and chalk-and-green scrollbars.

### Don't:
- **Don't** add gradients, textures, glows or drop shadows. The field is flat paint.
- **Don't** use red and green for wins and losses. Use bold chalk versus faint chalk.
- **Don't** put a label or eyebrow above a heading. The heading carries itself.
- **Don't** use emoji or Unicode glyphs as icons. The trophy, link, check, chevrons and sort arrows are authored SVG.
- **Don't** load anything from another server. The page's content security policy blocks it.
- **Don't** box content in cards. Blocks are separated by chalk rules on open turf.
