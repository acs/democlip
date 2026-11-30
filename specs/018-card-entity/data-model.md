# Data Model: Branding Cards as a Card Entity

The feature replaces one domain value (`IntroCard`) with one domain entity (`Card`) that holds a
card's whole description — its **background**, the **annotations** over it, and its **duration** —
and re-expresses the clip's title card and final card through it. It adds no aggregate, no stored
record and no schema version; it moves existing facts into one place. Nothing about the takes, the
cuts, the export plan's layout, the watermark, the clip properties, the profiles, the store or the
sidecar changes. The card is **derived**, not stored.

## `Card` — `src/domain/clip/Card.ts` (new)

The entity. A card's background, the annotations drawn over it, and how long it lasts.

| member | rule |
|---|---|
| `static of(background, annotations, seconds): Card \| null` | the one way a card is made; **null** when `seconds ≤ 0` (a card with no time to be shown in is no card); otherwise the opacity is normalised and the card is built |
| `background` | `CardBackground` — the frame it holds and the strength it is laid at (below) |
| `annotations` | `readonly Annotation[]` — the mark and the words, in draw order; built by the view (the domain measures nothing) |
| `seconds` | how long the card lasts, in seconds; the plan lays the timeline out by it |
| `CARD_BG_OPACITY` | `0.5` — **the card's own constant**, the value `CARD_BG_ALPHA` held in `IntroCard`; how strongly the held frame is laid over black |

**Rules**

- A card is a **value**: `Card.of` returns a new card or null, and a card never changes.
- The **duration** is the card's: the plan reads it (`introSeconds`/`outroSeconds`) and so does the
  review; a card with no time is no card.
- The **background's opacity** is the card's: the renderer and the encoder both read it, so a
  change to it is one edit and cannot drift (today it is a constant imported by both).
- The **annotations** are the card's content, of the app's own kinds — the mark an `ImageAnnotation`,
  the words `TextAnnotation`s. The card names no kind and holds no canvas.
- A card holds no bytes and no picture: the frame's **pixels** are the caller's (the review's
  element, the encoder's decoder), and the mark's bytes are the **picture store**'s.

## `CardBackground` — `src/domain/clip/Card.ts` (new)

| member | rule |
|---|---|
| `at` | the moment of the recording the card holds, in seconds — the **middle of the kept recording**, past any opening transition; clamped to `≥ 0` |
| `opacity` | `0 < opacity ≤ 1` — how strongly that frame is laid over black; normalised by the shared opacity rule (`opacityOf`) |

**Rule**: the moment is one answer both the review and the export read; today each computes "the
middle of the kept recording" itself (`clipFrameSource()` and `ExportPlan.cardSource()`), and the
two can differ by the export's end margin. The card is where the one answer lives.

## The branding rule — `src/ui/exporting/intro.ts` (changed)

Where a card is **built** from the clip, with the browser facts the domain cannot compute.

| member | rule |
|---|---|
| `INTRO_S` / `OUTRO_S` | `2` / `2` — how long each card lasts, unchanged |
| `asksForCards(clip)` | the clip's **add to video** switch alone, unchanged; a logo or a title on its own asks for nothing |
| `introFor(clip, when): Card \| null` | null when the clip asks for none, has no kept picture, or has no size; otherwise a Card whose background is the middle frame at `CARD_BG_OPACITY`, whose words are the clip's **title** and **description** and the **day line**, and whose mark is the clip's **logo** |
| `outroFor(clip, when): Card \| null` | the twin: the clip's **URL** as the headline, no description, the **day line** under it, the same mark and the same background |
| the builder | lays the words out as text annotations (`intro-text.ts`, one measurement for a face and a picture size) and the mark as an image annotation (`logo-rect.ts`), and hands both to `Card.of` with the background and the seconds |

**Rules**

- The builder is the **one** place a card's content is turned into annotations; the review and the
  export both draw what it built, so they cannot disagree.
- The **size** it lays out against is the clip's own picture size; the annotations are in
  **fractions**, so an export at another resolution draws the same card.
- The **mark** is built from the logo's known proportions (`logos.ts`) and the clip's picture
  aspect, so it needs no decode and the card is buildable as soon as the clip has a picture.
- A clip with no kept picture, or no size, yields **no** card (a card is drawn over a picture).

## The card's annotations

| part | rule | in the code |
|---|---|---|
| the **mark** | the clip's logo as an `ImageAnnotation`: `imageId = logoPictureId(name)`, the rect from `logoRect`, the logo's own aspect and the picture's — **scaled, never stretched**, centred in the logo row; opacity `1`; drawn with the card's shadow (below) | the builder; `logo-rect.ts`; `ui/logos.ts` |
| the **words** | `TextAnnotation`s: the title, the description (wrapped, a typed break kept) and the day line, centred in the room the mark leaves (`LOGO_SPACE`), each measured once and cached | `intro-text.ts` (unchanged) |
| the **day line** | the day the card was made and the app's name (`stampOf`), always present | `IntroCard.stampOf` → moves to the card's builder |

**Rule**: no new annotation kind is added; the mark and the words are the kinds the app already has,
so the one annotation layer draws them and nothing inside a kind marks them as a card's.

## `logos.ts` — `src/ui/logos.ts` (changed)

| member | rule |
|---|---|
| `Logo.width` / `Logo.height` | **new** — each app-served mark's own pixel size, so its proportions are known without decoding it |
| `LOGOS` | the list gains the two marks' sizes (democlip 294×216, graditone 748×1140); it stays data and DOM-free |

## `logo-image.ts` — `src/ui/exporting/logo-image.ts` (changed)

| member | rule |
|---|---|
| `loadLogo(name)` | puts the logo's bytes into the **picture store** under `logoPictureId(name)` — the same entry the **watermark** uses — instead of a private decode; one shared step, so a card's mark and the watermark share one copy of the file |
| `logoImage(name)` | **retires** — the mark is drawn by the image kind from the picture store, not by a card-specific decode |

**Rule**: a logo that will not load leaves no mark and the export goes on, exactly as today.

## `card-render.ts` — `src/ui/exporting/card-render.ts` (changed)

| member | rule |
|---|---|
| `drawCardBackground(ctx, w, h, card, paint)` | draws the frame `paint` lays down, brought to `card.background.opacity` over black — the opacity is the card's, not a module constant |
| `drawCard(ctx, card, w, h)` | draws the card's annotations over the frame already on the canvas: the **mark** with the card's shadow (`rgba(2,3,8,0.72)`, blurred from the height), then the **words** through the annotation layer; no `CardFace` |
| `CardFace` | **retires** — the card is the card |

**Rule**: this is the **one** drawing of a card; the review, the strip and the export all call it, so
the card a person watches and the card written into a file cannot differ.

## `ExportPlan` — `src/domain/clip/ExportPlan.ts` (changed)

| member | rule |
|---|---|
| `intro` / `outro` | `Card \| null` (was `IntroCard \| null`) |
| `introSeconds` / `outroSeconds` | `card.seconds` |
| `cardSource()` | the card's background moment — `card.background.at` — or removed in favour of reading the card directly; the still is fetched from it exactly as today |
| `soundOnly` | unchanged: a file with no picture has no card, so neither is part of the plan |

## `EncoderPort` — `src/application/ports/EncoderPort.ts` (changed)

| member | rule |
|---|---|
| `Frame.card` | `Card \| null` (was `CardFrame`) — the encoder hands the card to the renderer |
| `CardFrame` | **retires** — the parallel shape existed only to keep the view out of the port; `Card` is a domain value the port may carry |

## `offline-encoder.ts` — `src/infra/offline-encoder.ts` (changed)

| member | rule |
|---|---|
| `writeCard(card: Card, …)` | draws the still at `card.background.opacity` over black, then hands the `Card` to the renderer, for `card.seconds` |
| `cardStill(plan, takes, …)` | the frame is `card.background.at`, found in the plan's pieces as today (with the first-kept-picture fallback) |
| `CARD_FPS` | unchanged |

## The review's surfaces (changed)

| surface | rule |
|---|---|
| `clip.ts` — `cardNow()` / `outroNow()` | `Card \| null`; the cache is invalidated on any clip change, as today |
| `clip.ts` — `cardFrameSource()` | the card's background moment (`card.background.at`) |
| `playback.ts` — `paintCard(card)` | `drawCardBackground(ctx, w, h, card, …)` then `drawCard(ctx, card, w, h)` |
| `timeline-ui.ts` — the strip's card cells | the same `drawCardBackground`/`drawCard` with the `Card` |
| `sounds.ts` — the sound plan | the plan takes `cardNow()`/`outroNow()`, now Cards |
| `export-flow.ts` | reads `cardNow()`/`outroNow()`, now Cards |

## The publish flows (changed)

| surface | rule |
|---|---|
| `publish-flow.ts`, `youtube-flow.ts` | `introFor(clip)`/`outroFor(clip)` return Cards, handed to the export as today |

## What is deliberately untouched

The takes, the cuts, the export plan's **layout** (`outputTimeOf`, `outroAt`, `pieces`, `steps`),
the watermark, the clip properties, the profiles, the clip store, the annotation sidecar, the
automation surface and the MCP server. No new user-facing option, no new clip property, no card
chooser.

## State transitions

| from | event | to |
|---|---|---|
| a clip with a picture, **add to video** off | the switch is turned on | a title card and a final card appear on the timeline's head and tail, and in every export |
| a clip with the switch on | a word, the logo, the URL or the colour moves | the cards are rebuilt (the cache invalidated) and every surface follows; the background frame and strength do not move |
| a clip with the switch on | a take lands (the first picture) | the cards become buildable and appear; a later take only lengthens the clip |
| a clip with the switch on | a cut is approved through the middle of the kept recording | the cards' background frame moves to the new middle; the cards themselves do not change |
| a clip with the switch on | the switch is turned off | both cards are gone from the timeline, the review and every file |
| a clip in review | the playhead reaches the head or the tail | the card is drawn over the middle frame at its own strength, from the one renderer |
| a clip exported or published | the encoder walks the plan | the same card is written into the file at the head and the end |
| a **sound-only** clip | the switch is on | no card: there is no picture to draw one over |
| a clip whose logo will not load | a card is drawn | the card is drawn without its mark; the export goes on |
| the page reloaded | the clip is restored | the cards are rebuilt from the clip; nothing about a card was stored |

## Validation rules

| rule | where | test |
|---|---|---|
| a card with no time to be shown in is no card | `Card.of` | `Card.test.ts` |
| the background's opacity is the card's own, normalised | `Card.of` | `Card.test.ts` |
| the card's duration is what the plan lays out by | `ExportPlan.of` | `ExportPlan.test.ts`, `export-clip.test.ts` |
| a sound-only clip yields no card | the plan's `soundOnly`; the builder's picture gate | `export-clip.test.ts` |
| **add to video** off yields no card, whatever the logo or the title | `asksForCards` | `intro.test.ts` (re-expressed) |
| the mark is scaled, never stretched | `logoRect`, the mark's geometry | `logo-rect.test.ts` (unmodified), the `export.spec.ts` check |
| the two cards share the background frame and strength | the builder, the plan | `export-clip.test.ts`, the `export.spec.ts` check |
| the review and the file draw the same card | the one renderer | the `export.spec.ts` check |
| the card's rules run with no browser | `Card` imports no view and no browser | `Card.test.ts` (node) |
| every rule outside the card is unchanged | the annotation family, the clip, the cuts | the existing tests, **unmodified** |
