# Implementation Plan: Branding Cards as a Card Entity

**Branch**: `cards-refactor` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/018-card-entity/spec.md`

## Summary

The clip's two branding cards — the **title card** at the head of the timeline and the **final
card** at its end — are described today by a value, `IntroCard`, that holds only their **words**,
their **duration** and the **logo's name**. Everything else about a card is decided elsewhere: the
background's strength is a constant (`CARD_BG_ALPHA`) imported by two modules, the words are turned
into text annotations at draw time, and the mark is drawn by hand in the renderer. This change
introduces one domain entity, **`Card`**, that holds the whole of a card — its **background** (the
frame it holds and the opacity it is laid at), the **annotations** drawn over it (the mark as an
image annotation, the words as text annotations), and **how long it lasts** — and re-expresses the
title card and the final card as instances of it. `IntroCard` retires.

The change is a **behaviour-preserving refactor**: what a person sees in the review and in every
file is identical. The Card is a pure domain value; the browser facts its annotations need (a text's
measured width, a mark's own proportions) are supplied to it from the view, exactly as the text kind
already takes a measured width, so `src/domain/` still measures nothing and touches no canvas. The
review and every export keep drawing through the one card renderer, now reading the Card.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), ES modules; Vite 8 builds the app; Node 22 runs the tools and the MCP server.

**Primary Dependencies**: **No new dependency.** The change reuses the annotation family (`Annotation`, `ImageAnnotation`, `TextAnnotation`), the annotation layer (`drawAnnotations`), the picture store (`src/infra/images.ts`) and the logo list (`src/ui/logos.ts`). The logo's bytes already go to the picture store for the **watermark**; the card's mark joins that path.

**Storage**: N/A — a card is **derived**, not stored. It is built from the clip at review and export time and is written with nothing: it does not travel in the clip's snapshot, the clip store or the annotation sidecar. The mark's bytes live in the in-memory picture store for the session, as the watermark's do; no schema and no migration change.

**Testing**: Vitest in node for the Card entity and its rules (`Card.test.ts`) and for the export plan's card layout (`ExportPlan.test.ts`, `export-clip.test.ts`); the drawn card — the review and the file — is proved by a committed Playwright check in `e2e/checks/`, and the card's own drawing in a browser harness. The existing `Arrow`/`ImageAnnotation`/`TextAnnotation`/`SoundAnnotation`/`Clip`/`AnnotationSet` tests pass **unmodified**.

**Target Platform**: Modern browsers (Chrome, Firefox, Safari), installed as a PWA, offline; nothing leaves the machine.

**Project Type**: Single-page web app (`src/`, `web/`) plus the MCP server (`mcp/`) released with it.

**Performance Goals**: Unchanged. A card is drawn once per card frame, as today; the words are measured once per picture size and cached, as `cardText` already does; the mark is drawn from the picture store, as any image annotation is. No new per-frame work.

**Constraints**: `src/domain/` stays pure — the Card holds data and rules only, and the facts it cannot compute (a text's measured width, a mark's proportions) are handed in. The change is behaviour-preserving: the same frame, at the same strength, with the same words and the same mark, for the same two seconds each, in the review and in every export. Every message a person reads comes from a translation key (unchanged here — a card carries the person's own words and the app's name, which are marks).

**Scale/Scope**: Two cards, one entity. The change reaches the card's value and renderer, the branding rule, the export plan and the encoder port, the review's playback and strip, the two publish flows and the sound plan; roughly fifteen modules, plus the glossary and the ontology.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Verdict |
|---|---|---|
| I. The skills are the constitution | The plan follows **domain-model** (a concept with rules is a class in `src/domain/`; how it looks is the view's), **verification** (node tests for the Card's rules, a browser check for what is drawn), **project-workflow** (one change per PR, CI owns the version), **overview** (where each kind of code lives) and **branding** (the app's name and logo names are marks). No skill needs changing. | PASS |
| II. `src/domain/` is pure | The new `Card` is a value in `src/domain/clip/`: it holds a background, annotations and a duration, and measures nothing. The facts it cannot compute are handed in from the view, as the text kind already takes a measured width. | PASS |
| III. Every rule has a test beside it | `Card.test.ts` proves the entity's rules (no time means no card, the background's opacity, the annotations it carries, the duration). The branding rule's two builders and the plan's card layout are proved in `ExportPlan.test.ts`/`export-clip.test.ts`. | PASS |
| IV. What is drawn, played or encoded is proved in a browser | The card is drawn, so a committed check in `e2e/checks/` reads the review's card and an exported file's card back and shows they are the same, and unchanged from before the change. | PASS |
| V. The words come first | `card` is written into `docs/GLOSSARY.md` (and the ontology's `title-card`/`final-card` entries name it) in the first slice, before any code. | PASS |
| VI. One change per PR, CI owns the version | The delivery is sliced below into independent PRs; `package.json` is never bumped by hand. | PASS |

No violations; the Complexity Tracking table stays empty.

**Post-design re-check (after Phase 1)**: unchanged. The design adds one cohesive domain value and
moves existing facts into it; it introduces no new module kind, no new port, no new dependency and
no new persistence. The one browser fact the Card needs is supplied the way the text kind already
supplies it, so the purity gate holds. No gate needs justification.

## Project Structure

### Documentation (this feature)

```text
specs/018-card-entity/
├── plan.md              # This file
├── research.md          # Phase 0: the decisions and their alternatives
├── data-model.md        # Phase 1: the Card entity, its background, its annotations
├── quickstart.md        # Phase 1: how to prove the feature end to end
├── contracts/
│   └── card.md          # The card as drawn, the file, and the branding rule
└── tasks.md             # Phase 2 output (/speckit.tasks — not created here)
```

### Source Code (repository root)

```text
src/domain/clip/
├── Card.ts                        # NEW — the entity: background, annotations, seconds
├── Card.test.ts                   # NEW — its rules, in node
├── IntroCard.ts                   # DELETED — Card replaces it
├── IntroCard.test.ts              # DELETED — replaced by Card.test.ts
├── ExportPlan.ts                  # CHANGED — intro/outro are Cards; the background is the card's
└── ExportPlan.test.ts             # CHANGED — the card's layout, re-expressed

src/domain/annotation/             # UNCHANGED — the mark is an existing image annotation, and the
                                   # card's shadow is the card renderer's (see research)

src/application/
├── ports/EncoderPort.ts           # CHANGED — Frame.card carries the Card; CardFrame retires
├── export-video.ts                # CHANGED — ExportRunOptions.intro/outro are Cards
└── export-clip.ts                 # unchanged in shape — it already hands the cards through

src/infra/
└── offline-encoder.ts             # CHANGED — writeCard reads card.seconds and card.background;
                                   #           cardStill reads card.background.at

src/ui/exporting/
├── intro.ts                       # CHANGED — introFor/outroFor build Cards (the branding rule)
├── intro-text.ts                  # KEPT — the words as text annotations (one measurement)
├── card-render.ts                 # CHANGED — draws the Card: the background's strength, the
│                                  #           mark with its shadow, the words through the layer
├── logo-rect.ts                   # KEPT — the mark's rectangle, scaled never stretched
├── logo-image.ts                  # CHANGED — the logo goes to the picture store, as the watermark's
├── frame-renderer.ts              # CHANGED — prepare loads each card's mark; draw passes the Card
└── export-flow.ts                 # CHANGED — reads cardNow/outroNow

src/ui/clip/
├── clip.ts                        # CHANGED — cardNow/outroNow are Cards; the frame is the card's
├── playback.ts                    # CHANGED — paintCard draws the Card
├── timeline-ui.ts                 # CHANGED — the strip's card cells draw the Card
└── sounds.ts                      # CHANGED — the plan takes the Cards

src/ui/publishing/
├── publish-flow.ts                # CHANGED — introFor/outroFor return Cards
└── youtube-flow.ts                # CHANGED — the same

src/ui/logos.ts                    # CHANGED — each logo carries its own proportions (data)
docs/
├── GLOSSARY.md                    # CHANGED — card; title card and final card name the entity
├── FILES.md                       # CHANGED — the new module
└── ontology/solution-domain.md    # CHANGED — the branding concepts name Card
e2e/checks/                        # the card's committed browser proof
```

**Structure Decision**: The Card is one value in `src/domain/clip/`, beside `Clip` and
`ExportPlan`, because a card's rules (no time means no card; what its background and its annotations
are; how long it lasts) are the domain's, and the existing `IntroCard` already lives there. What a
card *looks like* stays in the view: the branding rule (`ui/exporting/intro.ts`) builds a Card from
the clip, supplying the browser facts (a text's measured width, the mark's proportions) the way the
text kind already does; the one renderer (`ui/exporting/card-render.ts`) draws it. The plan carries
the Card and the encoder hands it to the renderer, so `CardFrame` — a parallel shape that existed
only to keep the encoder port free of the view — retires. No new layer, no new port, no new
dependency.

## Delivery Slices

Each slice is its own branch and pull request, starting from `origin/main`, and each leaves the app
working.

1. **The words.** `docs/GLOSSARY.md` gains **card**, and its **title card** and **final card**
   entries name the entity; `docs/ontology/solution-domain.md` follows and its check passes. No code.
   Constitution V holds before anything is built.
2. **The entity.** `src/domain/clip/Card.ts` and `Card.test.ts`: the value, its rules and the
   background's opacity constant. Nothing uses it yet — the app still runs on `IntroCard` — so the
   entity lands and is proved on its own, with the whole existing suite green.
3. **The cards are Cards.** `IntroCard` retires: `introFor`/`outroFor` build Cards (the background's
   moment and strength, the mark as an image annotation from the picture store, the words as text
   annotations); the one renderer draws a Card; the plan, the encoder port and the encoder carry a
   Card; the review's playback, strip and sound plan read a Card. The card's own tests are
   re-expressed (`Card.test.ts`, `ExportPlan.test.ts`, `export-clip.test.ts`); every other test
   passes **unmodified**. The committed browser check lands here: the review's card and an exported
   file's card are the same, and unchanged.
4. **The words, again.** The glossary and the ontology are checked against what the slices actually
   named; the quickstart's steps are verified against the code; nothing else changes.

## Complexity Tracking

No constitution violations to justify.
