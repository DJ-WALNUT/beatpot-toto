---
name: BEATOTOPOT
description: A friend group's virtual-point prediction board for BPL arcade matches, built like an arcade prize counter.
colors:
  graphite: "#0e1014"
  panel: "#15181d"
  panel-raised: "#1b1f26"
  hairline: "#2a2f38"
  hairline-strong: "#3a414d"
  ink: "#edebe6"
  muted: "#8a909c"
  counter-brass: "#d9b45a"
  brass-dim: "#8f763a"
  ticket-paper: "#f4f1e8"
  ticket-ink: "#15181d"
  flap-cell: "#0a0b0e"
  danger: "#e5484d"
  ok: "#3fb27f"
typography:
  wordmark:
    fontFamily: "Alfa Slab One, Bebas Neue, serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.02em"
  display:
    fontFamily: "Pretendard Variable, Pretendard, system-ui, sans-serif"
    fontSize: "clamp(17px, 5vw, 30px)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Pretendard Variable, Pretendard, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Pretendard Variable, Pretendard, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Pretendard Variable, Pretendard, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.25
  numeral:
    fontFamily: "Bebas Neue, Pretendard Variable, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.04em"
    fontFeature: "\"tnum\""
rounded:
  flap: "2px"
  sm: "4px"
  md: "8px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  gutter: "16px"
  lg: "24px"
components:
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px"
  ticket-stub:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 14px 9px"
    height: "82px"
  ticket-stub-selected:
    backgroundColor: "{colors.ticket-paper}"
    textColor: "{colors.ticket-ink}"
    rounded: "{rounded.sm}"
  bet-slip:
    backgroundColor: "{colors.ticket-paper}"
    textColor: "{colors.ticket-ink}"
    rounded: "{rounded.md}"
    padding: "14px 16px 16px"
  button-place:
    backgroundColor: "{colors.ticket-ink}"
    textColor: "{colors.counter-brass}"
    rounded: "{rounded.sm}"
    height: "52px"
  button-primary:
    backgroundColor: "{colors.counter-brass}"
    textColor: "{colors.ticket-ink}"
    rounded: "{rounded.md}"
    height: "50px"
  input-field:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "48px"
  game-tab:
    textColor: "{colors.muted}"
    typography: "{typography.numeral}"
    height: "46px"
  game-tab-selected:
    textColor: "{colors.ink}"
  status-tag-open:
    backgroundColor: "{colors.counter-brass}"
    textColor: "{colors.ticket-ink}"
    padding: "0 10px"
    height: "22px"
  flap-cell:
    backgroundColor: "{colors.flap-cell}"
    textColor: "{colors.ink}"
    rounded: "{rounded.flap}"
---

# Design System: BEATOTOPOT

## Overview

**Creative North Star: "The Arcade Prize Counter"**

Every bet is a ticket punched out at the prize counter and every point is a brass token. The room is near-black graphite with panels one step lighter and hairline edges; the only chrome colour is counter brass. Against that dark counter, paper appears exactly where the player has committed to something: a picked stub, the bet slip, the "won" state. Numbers that change live in mechanical split-flap cells, so the board reads as hardware rather than as a dashboard.

The density is a phone held during a broadcast: one dominant match panel, large team names, a split pool bar, three stubs, then rows below. Desktop widens to a content column plus a sticky 360px slip and a left rail; nothing else rearranges. Team colours are league-owned data, never chrome: they colour names, pool bars, stub dots and exacta outlines, and nothing structural.

The world rejects the green-button sportsbook and the neon esports dashboard, and nothing may read as real-money gambling. Brass is a prize-counter metal, not a casino gold: it is flat, never gradiented, never glowing.

**Key Characteristics:**
- Graphite ground, one-step-lighter panels, 1px hairlines; flat by default.
- Counter brass as the single chrome accent (active tab, open tag, points, links, focus).
- Paper-white ticket stock marks commitment: selected stubs, the slip, ticket inversions.
- Split-flap cells for every changing number; Bebas Neue caps for every numeral.
- Perforations and half-circle notches as the recurring form signature.
- Team colours appear only as data.

## Colors

A dark graphite counter with one brass metal and one paper stock; team colours are supplied by the league and treated as data.

### Primary
- **Counter Brass** (counter-brass): active game tab underline, open status tag, point and token digits, links, the place-bet label, focus rings, text selection, the panel-heading punch dot, toasts. Its rarity is what makes the balance and the open state read first.
- **Tarnished Brass** (brass-dim): secondary brass for the "PT" unit beside the balance, hover borders on the avatar, the border of a won ticket.

### Secondary
- **Ticket Paper** (ticket-paper): the paper stock. Selected stubs, the bet slip, checked exacta cells. Always paired with **Ticket Ink** (ticket-ink) for text; secondary text on paper is ticket ink at 55-72% opacity.

### Neutral
- **Graphite** (graphite): page ground, the bottom nav and top bar (at 94% with 12px blur), and the colour the notches "cut through" to.
- **Panel** (panel): panels, the ranking table, inputs, the balance pill.
- **Raised Panel** (panel-raised): unselected stubs, avatar, menus, scheduled tags, skeleton shimmer midpoint.
- **Hairline** (hairline) / **Strong Hairline** (hairline-strong): 1px borders and dividers; the strong step for stub edges, dashed perforations on dark, and the draw segment of the pool bar.
- **Ink** (ink): primary text on dark.
- **Muted Steel** (muted): secondary text, inactive tabs and nav, the "vs" mark.
- **Flap Black** (flap-cell): the background of each split-flap cell.

### Status
- **Danger** (danger): errors on dark, the void tag, the ▼ odds tick (at 80%). On paper the slip uses a darker red (#b42318) so error text stays legible on ticket stock.
- **OK** (ok): the settled tag only, at 22% tint over panel.

### Team Colours (data, not tokens)
League-fixed: SILK HAT #bfbfbf, APINA VRAMeS #2f59bc, GiGO #4eabda, GAME PANIC #f4ae34, TAITO STATION Tradz #952323, ROUND1 #db242a, LEISURELAND #dd3f87; unknown teams fall back to #8a8f98. They live in `lib/domain.ts`, and text uses `readableOn()`, which lightens the hue until it clears 4.5:1 on the panel.

### Named Rules
**The Team-Colour-Is-Data Rule.** Team hues colour names, pool-bar segments, stub dots and exacta outlines only. They never fill a panel, a button, or a nav state.

**The Paper Means Committed Rule.** Ticket paper appears only where the player has picked or is about to place something, or where a ticket is shown. A paper surface that is not a choice dilutes the punch.

**The One Metal Rule.** Brass is the only accent. It is flat, never gradiented, glowing, or used as a large fill beyond tags, toasts and the login submit.

## Typography

**Display / UI Font:** Pretendard Variable (with Pretendard, system-ui)
**Numeral / Caps Font:** Bebas Neue (with Pretendard Variable), self-hosted
**Wordmark Font:** Alfa Slab One (with Bebas Neue), self-hosted

**Character:** Pretendard carries all Korean UI at heavy weights (700-800) for a printed-counter firmness; Bebas Neue is the scoreboard voice for every numeral, game tab and order label; Alfa Slab One is the stamped sign over the counter.

### Hierarchy
- **Display** (800, clamp(17px, 5vw, 30px), 1.05, -0.03em): team names in the match panel, coloured by team.
- **Headline** (800, 22px, -0.02em): page titles (ranking, my bets).
- **Title** (800, 15px, -0.01em): panel headings, section heads (14px), slip selection (16px).
- **Body** (400, 15px, 1.5): default text; explanatory copy capped near 60ch.
- **Label** (700, 12px): market names, stub labels, form labels (600, 13px), nav labels (600, 11px).
- **Numeral** (Bebas Neue 400, 15-34px, tabular): odds, balance, pool percentages (15px), game tabs (20px, 0.06em), slip stake (24px) and payout (28px), final score (34px).
- **Wordmark** (Alfa Slab One 400, 18px in the bar, 30px on login): BEA and POT in ink, the middle TOTO in brass (BEA·TOTO·POT); the Korean name 비토토팟 sits under it on the login page in brass Pretendard 800, widely tracked.

### Named Rules
**The Every-Number-Is-Bebas Rule.** Points, odds, percentages, scores and ordinals render in Bebas Neue with tabular figures; Korean prose numbers (dates, "0승 1패") stay in Pretendard.

**The Stamped-Sign Rule.** Alfa Slab One is the counter's sign: the wordmark, plus the small "vs" mark between team names. It never sets headings or body copy.

## Layout

Mobile first at 390px with a 16px gutter. A sticky 56px top bar (wordmark left, balance pill and avatar right) and a fixed 64px bottom nav frame the content; the page reserves nav height plus safe area at the bottom. Content stacks in a single column with 24px between blocks and 14px panel padding. The docked slip floats 8px from the edges above the nav, and the match panel adds 300px bottom padding while it is open.

At 960px and up: the top bar grows to 64px, the bottom nav becomes a 96px left rail with 76px rows, main content sits in a max 1200px column (padding 0 32px 48px 128px), and the match view splits into `minmax(0,1fr) 360px` with the slip and side panels sticky at 88px from the top.

Spacing is a loose 2px-step rhythm: 6, 8, 10, 12, 14, 16, 24. Stub rows use a `1fr 0.8fr 1fr` grid (A / draw / B) so the draw reads as the narrower option. Touch targets hold 44px minimum.

## Elevation & Depth

Flat by default. Depth comes from tonal steps (graphite, panel, raised panel) and 1px hairlines, not shadow. Shadows exist only on things that float above the counter.

### Shadow Vocabulary
- **Slip lift** (`box-shadow: 0 -2px 0 rgba(0,0,0,0.2), 0 18px 48px rgba(0,0,0,0.6)`): the docked bet slip.
- **Menu / toast float** (`box-shadow: 0 12px 32px rgba(0,0,0,0.5)` / `0 10px 28px rgba(0,0,0,0.5)`): the account menu and toasts.
- **Punch halo** (`box-shadow: 0 0 0 3px rgba(217,180,90,0.16)`): ring around the panel-heading brass dot; the same 3px brass ring at 18% is the input focus glow.
- **Flap sheen** (`box-shadow: inset 0 1px 0 rgba(255,255,255,0.04)`): top highlight on each flap cell.

### Named Rules
**The Only-Floating-Things-Cast Rule.** Panels, stubs and tickets sit flush with no shadow. Only the slip, menus and toasts lift.

## Shapes

Gently squared: 8px on panels, the slip, inputs and the login button; 4px on stubs, tickets, quick-stake buttons and the place button; 2px on flap cells and the pool bar; full pills for the balance and toasts; a 36px circle for the avatar.

The recurring silhouette is the ticket: a dashed perforation line (1px on dark, 2px on the slip) with half-circle notches cut into both sides on that line, the notch filled with whatever lies behind (panel or graphite) so it reads as a hole. Status tags are slanted parallelograms (6px skew via clip-path), like printed counter tags.

## Components

### Buttons
- **Place (on paper):** ticket ink fill, brass label, 800 weight 16px, 52px tall, 4px radius. Hover lifts 1px; disabled drops to 40% opacity.
- **Primary (on dark, login/auth):** brass fill, ticket-ink label, 50px, 8px radius; hover brightens 8%, active presses 1px.
- **Quick stake (on paper):** 40px, transparent with a 1px ink-at-20% border, 4px radius, hover tints ink 6%.
- **Focus:** global 2px brass outline at 2px offset.

### Ticket Stub (signature)
The selectable odds option. Raised panel, strong-hairline 1px edge, 4px radius, 82px tall (52px compact variant shows only the team dot and odds). A team-coloured dot and label sit above a dashed perforation; the odds flap number sits below; notches cut both sides on the perforation. Hover lightens the edge toward ink. **Selected** inverts to ticket paper with ticket ink, notches cut through to graphite, with a 260ms punch scale and 300ms notch bloom. **Closed** goes transparent with odds struck by a 1px muted hairline. **Won** takes a brass edge and a 14% brass tint.

### Flap Number (signature)
Every changing number. One flap-black cell per character (0.62em x 1.28em, 2px radius, 1px gap), split by a 1px hinge line at mid-height; separators sit in narrow transparent cells. Brass digits for points, ink digits for odds, ticket ink on paper (where the hinge is a faint crease, never a strike). On change, each character folds top-half then bottom-half (120ms each) with a staggered delay left to right, and a ▲ brass / ▼ muted-red tick fades in. Reduced motion swaps instantly.

### Bet Slip (signature)
Paper ticket docked above the nav (mobile) or sticky in the side column (desktop). Header row: market label, selection, odds flaps, close button; then a 2px dashed perforation with 16px graphite notches at each end. Body: stake input (white field, Bebas 24px, ink border on focus), four quick-stake buttons, expected payout in Bebas 28px, balance before and after, note, place button. Enters with a 280ms rise; placing tears the stub up and away (rotate -4deg) while the body drops, 420ms.

### Pool Bar
An 8px split bar, 2px radius, 2px gaps: team A colour, strong-hairline draw, team B colour, widths eased over 600ms. Legend below in Bebas 15px with team-coloured percentages and a muted draw share.

### Cards / Containers
- **Panel:** panel fill, 1px hairline, 8px radius, a 48px head row divided by a hairline, title preceded by an 8px brass punch dot with halo, optional muted aside right. Body padding 14px.
- **Bet Ticket (My Bets):** panel fill, hairline, 4px radius, notches above a dashed footer; facts in Bebas 19px. Won: brass-dim edge and 7% brass tint, brass status and payout. Lost: 72% opacity. Cancelled/refunded: selection struck through.

### Inputs / Fields
48px, panel fill, 1px hairline, 8px radius, 16px text. Hover strengthens the hairline; focus swaps the border to brass with a 3px brass ring at 18%. Selects use 40px, strong hairline, 4px radius.

### Chips / Status Tags
22px slanted parallelograms, 12px 800 weight. Open: brass on ticket ink. Scheduled: raised panel, muted. Closed: ink fill. Settled: ok tint. Void: danger tint.

### Navigation
- **Top bar:** sticky graphite at 94% with 12px blur, wordmark left, balance pill (brass token icon, brass flap digits, brass-dim "PT") and avatar right.
- **Game tabs:** three equal columns, Bebas 20px at 0.06em, muted; selected turns ink with a 3px inset brass underline.
- **Bottom nav / rail:** four items, 22px line icons over 11px labels, muted; active is brass. Becomes a left rail on desktop.

## Do's and Don'ts

### Do:
- **Do** put every changing number in Flap Number cells: brass digits for points, ink for odds.
- **Do** invert to ticket paper (#f4f1e8 with ticket ink) to show a pick, and cut the notches through to the ground behind.
- **Do** pass every team colour used as text through `readableOn()` so it clears 4.5:1 on the panel.
- **Do** mark states as printed hairlines: hairline at rest, paper when picked, struck through when closed.
- **Do** keep panels flat on the 8px radius with a 1px hairline; reserve shadow for the slip, menus and toasts.
- **Do** honour reduced motion: flaps swap instantly and all animation collapses.

### Don't:
- **Don't** use team colours for chrome (buttons, panel fills, tabs, nav states).
- **Don't** add a second accent or a brass gradient or glow; brass stays flat.
- **Don't** use green call-to-action buttons, neon, or anything that reads as a real-money sportsbook or casino.
- **Don't** set headings or body text in Alfa Slab One; it is the wordmark and the "vs" stamp only.
- **Don't** draw the flap hinge as a dark strike on paper; on ticket stock it is a faint crease.
