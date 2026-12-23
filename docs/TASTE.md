# Visual Taste Guide — SMT Ratio B2B

> **Status:** `v1.1 (History-Enriched & Calibrated)` — Locked from user 5-screen calibration (`2026-12-22`) and historical feedback archive review.
> Companion to `docs/DESIGN.md` (rules/tokens) and `docs/SCAN_PLAYBOOK.md` (contracts/exceptions). Do not duplicate token tables here.

## 1. Trade-off Priority Stack

When two reasonable choices conflict, pick the left side:

1. **UX Clarity & Ownership** > Visual compactness (e.g., keep `+ Add evidence` inside the `Case facts` tab panel rather than merging it into the shared tab bar).
2. **Quiet UI** > Explanatory chrome (if layout/affordance shows the state, drop the helper text).
3. **95% Uniformity** > Local convenience (match the system control size/pattern before inventing a one-off).
4. **Clear Focal Hierarchy** > Equal visual weight (one primary metric/CTA leads; metadata steps back).
5. **Sibling Symmetry** > Ad-hoc block styling (peer sections/cards share shape, density, and action placement).

## 2. Intentional Domain & UX Conventions (DO NOT FLAG)

- **Dual Ratio Color Semantics (Intentional):** Purple/Yellow (`A / B` or catalog reference) represents raw KNIA catalog data *before* party mapping; Blue/Gray (`Insured / Counterparty`) represents mapped case parties *after* identification. Never flag this contrast as a dual-language defect.
- **Two Tab Patterns by UX Semantics (Intentional):** Underline tabs (`Step 2`, `Rule Management`) = independent parallel sections. Pill sequential tabs (`Step 4`) = sequential workflow stages (`1 Internal report -> 2 Customer notice`). Do not force Step 4 tabs into underline style.
- **Step 4 Airy Spacing (Intentional):** Keep Step 4's spacious hero card padding/gap (`E12` is approved intentional breathing room, not a bug).
- **Scrollable Floating Bar Overlap (Acceptable):** Floating action bar overlapping lower scrolled cards/sections at default scroll is acceptable when users can scroll past it. Only flag *permanent/unscrollable* clipping or overlap.
- **Home `list | grid` Toggle (`E13`):** Icon-only layout toggle semantics are intentional; shared segmented styling and motion still apply.
- **KNIA Standard 3-Option Segmented (`Yes | No | Unknown`):** The three semantic options are intentional; shared segmented styling and motion still apply.

## 3. Confirmed Anti-Patterns (`T01`–`T08`)

Flag concrete occurrences by tag, exact PNG filename, and UI region:

- **`T01` — Unintentional component/pattern drift:** Inconsistent styling or behavior across peers, *excluding* the approved purple/yellow vs blue/gray ratio semantics and Step 4 sequential tabs in §2.
- **`T02` — Permanent clipping, truncation, or layout breakage:** Unscrollable overlap or split-view drawers squeezing primary table titles mid-word while sibling columns waste blank width.
- **`T03` — Hollow / unfinished empty state:** Oversized blank box containing only a lone tiny icon and no concise copy/affordance, while its trigger button sits detached (e.g., `Party statements` in Create Case).
- **`T04` — Ragged peer typography & card metadata rhythm:** Mixed `12px`/`14px` text heights inside one table row causing uneven baseline bounce (*nhấp nhổm*), or inconsistent badge slots across sibling cards. *(Step 2 preferred pattern: remove redundant `Video` badge at card start; place status badge to the LEFT of confidence score.)*
- **`T05` — Unexpected pre-filled defaults in create forms:** Create Case input fields must default to empty placeholders, not pre-filled values (e.g., pre-filled `Accident time` / `Location`).
- **`T06` — Static vs interactive ambiguity:** Read-only tags visually impersonating buttons, clickable links (`Open`) rendered as plain body text, or one sibling link carrying an accidental "selected" fill (`CASE-2026-0148` in `Related cases`).
- **`T07` — Redundant chrome & copy:** Subtitles/helpers repeating headings, duplicate CTAs, noisy prefixes (`Final` beside ratios), or unnecessary status badges.
- **`T08` — Fragmented control sizing:** Scattered `sm`/`xs` buttons on standard CTAs, modals, or cards outside approved dense micro-chrome (`E02` video transport, `E07` lightbox Moments pill).

## 4. 8-Point Binary Critique Rubric

Evaluate each screenshot with strict **Yes / No** answers (explain every `No` in one line):

1. **2-second scan path:** Does the primary metric or CTA read first without badges/metadata competing?
2. **Subtraction test:** Could any visible label, badge, icon, or wrapper be deleted with zero information loss?
3. **Sibling symmetry:** Do adjacent peer blocks share shape, padding, control height, and action alignment?
4. **Intentional semantics respected:** Are any apparent differences *unintentional* drift (not §2 domain rules)?
5. **Unscrollable clear:** Are all controls reachable and free of permanent/unscrollable clipping or overlap?
6. **Empty-state polish:** Do empty states provide clear concise copy/affordance matching neighboring dropzones/cards?
7. **Affordance clarity:** Can you tell static tags from clickable buttons/links at a glance, with no accidental selected look?
8. **Split-view legibility:** In drawer/narrow (`1280×800`) views, do primary titles stay readable without wasteful empty neighbor columns?

## 5. Locked Visual Anchors

| Role | Screenshot | 1-line rationale |
|---|---|---|
| **Gold Standard 1** | `14-step3-kanban__dark__1440x900.png` | Balanced density, crisp focal hierarchy, ordered tonal elevation, zero visual noise |
| **Anti-Reference 1** | `06-rule-drawer__dark__1440x900.png` | Premature left-table title truncation + static/interactive ambiguity (`Match conditions` / `Related cases`) |
| **Anti-Reference 2** | `23-modal-create-case__dark__1440x900.png` | Hollow `Party statements` empty box + unexpected pre-filled `Accident time`/`Location` defaults |

## 6. Reviewer Guardrails

- Cite exact **screenshot filename + UI region + `T01`–`T08` tag** (or `VISUAL-BUG`) for every visual finding.
- Never write adjective-only feedback; name the changed property, location, and outcome.
- Respect `docs/SCAN_PLAYBOOK.md` approved exceptions (`E01`–`E03`, `E07`–`E09`) and §2 intentional rules above.
- Separate **hard defects** (runtime/contrast/truncation/clipping) from **taste polish** (rhythm/symmetry/subtraction/empty states).

## 7. History-Enriched Taste Rules (`H01`–`H08`)

- **`H01` — Four-layer scan:** Step indicator → context heading → main canvas → contextual floating CTA; visualize before helper copy.
- **`H02` — Anchored flow:** Expand/collapse and the floating action bar stay in place; preserve geometry, focus, and scroll; swap actions in place; no bounce, jump, or remount.
- **`H03` — Timeline first:** Give the synchronized timeline the widest span; stack support controls; camera title and lane form one target; use pill resize handles.
- **`H04` — One overlay geometry:** Modal/popover defaults to `600px` wide, content-fit up to `640px` high, one scroll body, no redundant close X.
- **`H05` — Quiet status:** Use neutral text plus a semantic dot; reserve filled color for counts, selection, and outcomes.
- **`H06` — Media and ratio hierarchy:** Main frame largest; secondary strips preserve aspect ratio; reveal arrows on hover; use thin comparison bars and circular confidence scores.
- **`H07` — Sequenced depth:** One dark glass analysis layer keeps video visible; stream/reason/complete sequentially; use a restrained focal accent and preserve base surfaces.
- **`H08` — Tables breathe:** Fit columns to the viewport; fixed header/body scroll; align headers to cells; put filtered counts beside filters.
