---
name: Stumped
description: Alan Fletcher cut-paper wit poster design system for daily IPL cricket puzzles
world: "brand-identity-canon-fletcher-wit-poster"
colors:
  cobalt-paper: "#1450B8"
  cobalt-hover: "#0F3E94"
  leaf-green: "#48963B"
  leaf-edge: "#3A7D2E"
  poppy-red: "#D83828"
  close-amber: "#D97706"
  paper-ground: "#F2EDE2"
  paper-card: "#FFFFFF"
  paper-warm: "#EAE3D5"
  paper-deep: "#DFD6C3"
  marker-ink: "#1A1A1A"
  ink-secondary: "#4A463F"
  ink-muted: "#787168"
typography:
  display:
    fontFamily: "Patrick Hand, system-ui, sans-serif"
    fontSize: "4.25rem"
    fontWeight: 400
    lineHeight: 0.96
    letterSpacing: "0em"
  headline:
    fontFamily: "Patrick Hand, system-ui, sans-serif"
    fontSize: "1.953rem"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0em"
  title:
    fontFamily: "DM Sans, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "DM Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  sm: "4px"
  md: "8px"
  lg: "16px"
  pill: "999px"
spacing:
  3xs: "4px"
  2xs: "8px"
  xs: "12px"
  s: "16px"
  m: "24px"
  l: "32px"
  xl: "48px"
  2xl: "72px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-paper}"
    textColor: "{colors.paper-card}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-hover}"
  button-secondary:
    backgroundColor: "{colors.paper-warm}"
    textColor: "{colors.marker-ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  input-search:
    backgroundColor: "{colors.paper-ground}"
    textColor: "{colors.marker-ink}"
    rounded: "{rounded.md}"
    padding: "13px 16px"
  card-panel:
    backgroundColor: "{colors.paper-card}"
    textColor: "{colors.marker-ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  chip-status:
    backgroundColor: "{colors.paper-ground}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
---

# Design System: Stumped

## Overview

**Creative North Star: "The Cut-Paper Wit Poster"**

Stumped replaces dark sports-broadcast clichés with an Alan Fletcher-inspired cut-paper poster arena on warm paper stock (`#F2EDE2`). Every screen pairs playful editorial wit—marker-drawn display headlines, poppy-red crayon underlines, and slightly tilted cut-paper mode tabs—with crisp, instant daily puzzle usability.

**Key Characteristics:**
- Warm poster-paper ground (`#F2EDE2`) with crisp white paper cards (`#FFFFFF`) and warm recessed paper (`#EAE3D5`)
- Three primary cut-paper ink/paper hues: Cobalt Paper (`#1450B8`), Leaf Green (`#48963B`), and Poppy Red (`#D83828`)
- `Patrick Hand` marker display headlines paired with `DM Sans` body copy and `JetBrains Mono` tabular figures
- Cobalt `1px` structural rules and subtle `-0.8deg` / `0.8deg` card tilts that straighten on hover/focus

## Colors

### Primary
- **Cobalt Paper** (`cobalt-paper`): Primary buttons, active navigation states, crosshair highlights, and structural horizontal rules.
- **Cobalt Hover** (`cobalt-hover`): Pressed/hover state for primary actions.

### Secondary
- **Leaf Green** (`leaf-green`): Exact solved cells, cut-paper cricket stumps artwork, and success badges.
- **Poppy Red** (`poppy-red`): Crayon hero underline, spark accents, featured cut-paper tabs, and miss/error states.

### Neutral
- **Paper Ground** (`paper-ground`): Warm off-white poster sheet (`#F2EDE2`) across viewport and header.
- **Paper Card** (`paper-card`): Pure white cut-paper cards (`#FFFFFF`) for mode tiles, grid cells, and modals.
- **Paper Warm** (`paper-warm`): Recessed paper (`#EAE3D5`) for axis plaques, secondary buttons, and footers.
- **Marker Ink** (`marker-ink`): Deep charcoal (`#1A1A1A`) for headlines and primary copy.
- **Ink Secondary / Muted** (`ink-secondary`, `ink-muted`): Supporting copy and metadata captions.

### Named Rules
**The Cut-Paper Contrast Rule.** Keep backgrounds in warm paper (`#F2EDE2`) or white (`#FFFFFF`); reserve Cobalt, Leaf Green, and Poppy Red for cut-paper tabs, primary actions, and semantic game states.
**The Tabular Numerals Rule.** Every live score, rarity percentage, life counter, and keycap uses `tabular-nums`.

## Typography

**Display Font:** `Patrick Hand` (with `system-ui, sans-serif` fallback)
**Body Font:** `DM Sans` (with `system-ui, -apple-system, sans-serif` fallback)
**Label/Mono Font:** `JetBrains Mono` (with `ui-monospace, monospace` fallback)

### Hierarchy
- **Display** (`400`, `clamp(2.75rem, 5.5vw, 4.25rem)`, `0.96` line-height): Hub poster headline.
- **Headline** (`400`, `clamp(2rem, 4vw, 2.441rem)`, `1.08` line-height): Game mode page titles.
- **Title** (`600`, `1.25rem`, `1.3` line-height): Mode card titles and modal headings.
- **Body** (`400`–`500`, `1rem`, `1.5` line-height): Descriptions and player search rows.
- **Label** (`600`, `0.75rem`, `tabular-nums`): Cut-paper tabs, rarity %, lives, and keycaps.

## Layout

Centered `1240px` max-width viewport (`main-viewport`). The Hub pairs an asymmetric poster hero (headline + crayon underline left, cut-paper stumps emblem + Daily Sweep scoreboard right) above a cobalt-ruled (`1px solid #1450B8`) 12-column mode grid. Game boards like `.grid-matrix` cap at `780px` wide on a `4px` spacing scale.

## Elevation & Depth

Depth comes from crisp paper-on-paper layering (`Paper Ground` → `Paper Card`) with `1px solid rgba(26, 26, 26, 0.14)` hairlines and soft neutral paper shadows (`0 2px 6px rgba(26, 26, 26, 0.08)` resting, `0 12px 28px -8px rgba(26, 26, 26, 0.14)` elevated).

## Shapes

- **Cut-Paper Tabs & Keycaps** (`3px`–`4px`): Small tilted category tabs and `1`–`9` keyboard keycaps.
- **Controls & Tiles** (`8px`): Buttons, search inputs, `.grid-cell`, `.grid-axis`, and mode cards.
- **Arena Panels** (`16px`): Outer game containers (`.grid-panel`).

## Components

- **Primary Button:** Solid `Cobalt Paper` (`#1450B8`) with white text (`10px 16px` padding, `8px` radius).
- **Mode Cards:** White paper cards with tilted cut-paper tabs (`WORDLE`, `3×3 GRID`, `STINTS`, `QUIZ`, `DYNASTY`, `AUCTION`, `BLITZ`) and `-0.8deg` / `0.8deg` resting tilt that straightens on hover.
- **Grid Matrix Cell:** White paper tile (`116px` min-height) with `1`–`9` keycap, crosshair axis illumination in Cobalt, `260ms` lock-in animation in Leaf Green, and `340ms` horizontal shake in Poppy Red.

## Do's and Don'ts

### Do:
- **Do** keep all spacing on the `4px` scale and straighten tilted cards on hover/focus.
- **Do** use `tabular-nums` for all scores, rarity percentages, and keycaps.
- **Do** respect `prefers-reduced-motion: reduce`.

### Don't:
- **Don't** reintroduce dark neon glows, multi-hue gradients, or gradient text.
- **Don't** replace SVG icons or cut-paper illustrations with raw emoji.
