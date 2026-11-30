---
description: "Task list for the Card entity"
---

# Tasks: Branding Cards as a Card Entity

**Input**: Design documents from `/specs/018-card-entity/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/card.md](./contracts/card.md), [quickstart.md](./quickstart.md)

**Tests**: **Included.** The project's constitution (III) requires a node test beside every rule, and the spec's own stories US2/US3 are proved by tests; what is **drawn** is proved by a committed browser check (IV). The Card's own tests are **re-expressed** because the card's type changes by design; every test of a rule outside the card passes **unmodified**.

**Organization**: Tasks are grouped by user story. This is a **behaviour-preserving refactor**, so the three stories are facets of one change — US2 and US3 are proved with US1's wiring — and their phases interleave rather than being wholly independent deliverables. Each phase still ends in a checkpoint that can be verified on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths are in each description

## Path Conventions

Single project: `src/` and `web/` for the app, `e2e/checks/` for the browser suite, `docs/` for the words.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The words come first (constitution V) — the entity is named in the glossary and the ontology before any code.

- [X] T001 Add **card** to `docs/GLOSSARY.md` and make the **title card** and **final card** entries name the entity, in the recording section
- [X] T002 [P] Update `docs/ontology/solution-domain.md` (and `docs/ontology/ontology.jsonld` if the branding concepts are listed there) so **title card** and **final card** name the `Card` entity; `npm run ontology:check` passes
- [X] T003 [P] Add the new module to `docs/FILES.md` (`src/domain/clip/Card.ts` in place of `IntroCard.ts`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The entity and the shared browser pieces every story builds on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Create the `Card` entity in `src/domain/clip/Card.ts`: `Card.of(background, annotations, seconds)` returns null when `seconds ≤ 0` and otherwise holds `background` (`CardBackground` — `at` the middle kept frame, `opacity` normalised), `annotations` and `seconds`, and export `CARD_BG_OPACITY` (data-model.md `Card.background.opacity`, `Card.background.at`, `Card.seconds`, `Card.annotations`)
- [X] T005 [P] Add each mark's own pixel size to `src/ui/logos.ts` — `Logo.width` / `Logo.height` (democlip 294×216, graditone 748×1140) — so a mark's proportions are known without decoding it (data-model.md `Logo.width`, `Logo.height`)
- [X] T006 [P] Change `src/ui/exporting/logo-image.ts` to put a logo's bytes into the **picture store** under `logoPictureId(name)` — the entry the watermark already uses — and retire the private decode; factor the shared step so `src/ui/clip/watermark.ts` uses it too
- [X] T007 Build the cards in `src/ui/exporting/intro.ts`: `introFor`/`outroFor` return `Card | null`, laying the words out as text annotations (`intro-text.ts`) and the mark as an image annotation (`logo-rect.ts`), with the background (`at` + `CARD_BG_OPACITY`) and the seconds; keep the **add to video** gate, the no-picture gate and `INTRO_S`/`OUTRO_S` (depends on T004, T005, T006)

**Checkpoint**: The `Card` exists and is buildable from a clip; nothing draws it yet.

---

## Phase 3: User Story 1 - The branding cards a person watches and exports are unchanged (Priority: P1) 🎯 MVP

**Goal**: The title card and the final card are `Card`s, and what a person sees in the review and in every file is **identical** to before.

**Independent Test**: With a clip carrying a title, a description, a URL and a logo and **add to video** on, play the review and export WebM and MP4 — the head card and the end card show the same frame at the same strength, with the same words and mark, for two seconds each; turn the switch off and neither appears. The committed check in `e2e/checks/export.spec.ts` proves it.

### Implementation for User Story 1

- [X] T008 [US1] Draw the `Card` in `src/ui/exporting/card-render.ts`: `drawCardBackground(ctx, w, h, card, paint)` uses `card.background.opacity`, `drawCard(ctx, card, w, h)` draws the mark (with the card's shadow) and the words from `card.annotations`, and `CardFace` retires
- [X] T009 [US1] Carry the `Card` in `src/domain/clip/ExportPlan.ts`: `intro`/`outro` are `Card | null`, `introSeconds`/`outroSeconds` are `card.seconds`, and the still's moment is the card's background
- [X] T010 [US1] Carry the `Card` in `src/application/ports/EncoderPort.ts`: `Frame.card` is `Card | null` and `CardFrame` retires
- [X] T011 [US1] Read the `Card` in `src/infra/offline-encoder.ts`: `writeCard` uses `card.seconds` and `card.background.opacity`, and `cardStill` uses the card's background moment
- [X] T012 [US1] Draw the `Card` in `src/ui/exporting/frame-renderer.ts`: `prepare` loads each card's mark into the picture store, and `draw` passes `frame.card` to `drawCard`
- [X] T013 [US1] Make `src/ui/clip/clip.ts` carry `Card`s: `cardNow`/`outroNow` return `Card | null`, and the frame moment comes from the card's background
- [X] T014 [US1] Draw the `Card` in `src/ui/clip/playback.ts`: `paintCard(card: Card)` calls `drawCardBackground`/`drawCard`
- [X] T015 [P] [US1] Draw the `Card` in the strip's card cells in `src/ui/clip/timeline-ui.ts`
- [X] T016 [P] [US1] Take the `Card`s in `src/ui/clip/sounds.ts`
- [X] T017 [P] [US1] Read the `Card`s in `src/ui/exporting/export-flow.ts`
- [X] T018 [P] [US1] Take the `Card`s from `introFor`/`outroFor` in `src/ui/publishing/publish-flow.ts`
- [X] T019 [P] [US1] Take the `Card`s from `introFor`/`outroFor` in `src/ui/publishing/youtube-flow.ts`
- [X] T020 [P] [US1] Make `ExportRunOptions.intro`/`outro` `Card | null` in `src/application/export-video.ts`
- [X] T021 [US1] Delete `src/domain/clip/IntroCard.ts` and `src/domain/clip/IntroCard.test.ts` (depends on T008–T020)
- [X] T022 [US1] Re-express `src/ui/exporting/intro.test.ts` for the `Card` shape (the content is now annotations; the background and seconds are the card's) (depends on T007)
- [X] T023 [US1] Re-express `src/domain/clip/ExportPlan.test.ts` to build `Card`s and read `card.seconds` (depends on T009)
- [X] T024 [US1] Re-express `src/application/export-clip.test.ts` to build `Card`s (depends on T009)
- [X] T025 [P] [US1] Re-express `src/application/export-video.test.ts` to build `Card`s (depends on T020)
- [X] T026 [P] [US1] Re-express `src/application/publish-to-bluesky.test.ts` to build `Card`s
- [X] T027 [P] [US1] Re-express `src/application/publish-to-youtube.test.ts` to build `Card`s
- [X] T028 [US1] Add the card's committed browser check to `e2e/checks/export.spec.ts`: the head card's words and mark over the dimmed frame, the file carrying the same two cards, the strength unchanged, and the switch gating them (quickstart.md, "The card, in a browser")

**Checkpoint**: The cards are `Card`s and behave exactly as before; the browser check passes and every non-card test passes unmodified.

---

## Phase 4: User Story 2 - A card is one thing, described in one place (Priority: P2)

**Goal**: The card's background, its opacity, its mark, its words and its duration are found in the one entity, and the duplicated strength constant and the two moment computations are gone.

**Independent Test**: Read the card and point its background, opacity, mark, words and duration to the one entity; change the opacity there and confirm both the review and an export follow it, with no second edit. The implementation is delivered by T004 and T007–T013; this phase adds the assertions that prove it and removes the last duplicate.

### Implementation for User Story 2

- [X] T029 [US2] Remove the last duplicate of the background's strength: `src/ui/exporting/card-render.ts` and `src/infra/offline-encoder.ts` read `card.background.opacity`, and no module imports a card-background constant (data-model.md `Card.background.opacity`)
- [X] T030 [US2] Remove the second computation of the card's moment: `src/ui/clip/clip.ts` and `src/domain/clip/ExportPlan.ts` read `card.background.at`, so the review and the file use one moment (data-model.md `Card.background.at`)
- [X] T031 [US2] Add a node test in `src/domain/clip/ExportPlan.test.ts` that the plan's `intro`/`outro` are the very `Card`s given and that the layout uses their `seconds` (data-model.md `Card.seconds`)
- [X] T032 [P] [US2] Add a node test in `src/ui/exporting/intro.test.ts` that both cards are `Card`s and that the content is annotations of the app's kinds — the mark an `ImageAnnotation`, the words `TextAnnotation`s (data-model.md `Card.annotations`)

**Checkpoint**: The card's parts are provably in one place; changing the opacity there moves both the review and the file.

---

## Phase 5: User Story 3 - A card's rules are proved without a browser (Priority: P3)

**Goal**: The Card entity's rules run and are proved in node, with the drawing left to the browser.

**Independent Test**: Run the unit suite with no browser and no dev server; the Card's rules pass there. Then run the browser check for the drawing.

### Tests for User Story 3

- [X] T033 [US3] Write `src/domain/clip/Card.test.ts`: `Card.of` is null for `seconds ≤ 0`; the background's `at`/`opacity` are the card's and the opacity is normalised; the annotations and the seconds are held (data-model.md `Card.seconds`, `Card.background.opacity`, `Card.background.at`, `Card.annotations`)
- [X] T034 [US3] Add to `src/ui/exporting/intro.test.ts` the branding rule's rules: **null** with the switch off, **null** for a clip with no kept picture, a two-second card with the switch on, the URL as the final card's headline, and a logo alone producing no card
- [X] T035 [US3] Add to `src/application/export-clip.test.ts` that a **sound-only** clip yields no card in the plan

**Checkpoint**: Every rule of the Card is proved in node; the drawing is proved by T028.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: The words, the guide and the whole gate, once the slices have landed.

- [X] T036 [P] Re-read `docs/GLOSSARY.md` and `docs/ontology/solution-domain.md` against what the slices actually named and fix any drift
- [X] T037 Run the quickstart's node and browser steps in `specs/018-card-entity/quickstart.md` and correct the document if a step or a command changed
- [X] T038 Run the whole gate: `npm run lint && npm run typecheck && npx vitest run && npm run build && npm run test:e2e && npm run ontology:check`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies; T001 first (constitution V), T002/T003 parallel
- **Foundational (Phase 2)**: depends on Setup; **blocks every story**. T004 first, T005/T006 parallel, then T007
- **User Story 1 (Phase 3)**: depends on Foundational; the core deliverable
- **User Story 2 (Phase 4)**: depends on US1's implementation (T008–T013); adds the assertions
- **User Story 3 (Phase 5)**: depends on Foundational and US1; the rule tests
- **Polish (Phase 6)**: depends on all desired stories

### Within Each Story

- The entity before its builder (T004 → T007)
- The plan and the encoder port before the encoder and the renderer that read them (T009, T010 → T011, T012)
- The wiring before the old value is deleted (T008–T020 → T021)
- The browser check after the drawing is wired (T008 → T028)
- The tests are re-expressed with the type change (T022–T027) and the rules added after (T031–T035)

### User Story Dependencies

- **US1 (P1)**: the whole refactor; delivers the behaviour-preserved cards.
- **US2 (P2)**: proves the "one place" property US1's wiring establishes; no separate implementation.
- **US3 (P3)**: proves the Card's rules in node; independent of the drawing.

### Parallel Opportunities

- T002 and T003 together.
- T005 and T006 together.
- T015–T020 together (different files, each a caller of the Card).
- T025, T026, T027 together (different test files).
- T031 and T032 together.
- T036 alongside anything in Polish.

---

## Parallel Example: User Story 1

```bash
# The callers, once the plan and the port carry the Card:
Task: "Draw the Card in the strip's card cells in src/ui/clip/timeline-ui.ts"
Task: "Take the Cards in src/ui/clip/sounds.ts"
Task: "Read the Cards in src/ui/exporting/export-flow.ts"
Task: "Take the Cards in src/ui/publishing/publish-flow.ts"
Task: "Take the Cards in src/ui/publishing/youtube-flow.ts"
Task: "Make ExportRunOptions.intro/outro Card | null in src/application/export-video.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 (the words) → Phase 2 (the entity and the builder)
2. Phase 3 (the refactor and the browser check)
3. **STOP and VALIDATE**: the review and an export show the same cards as before, and every non-card test passes unmodified

### Delivery Slices (one pull request each)

The plan's four slices map onto these phases, each starting from `origin/main` and each leaving the app working:

1. **The words** — T001–T003
2. **The entity** — T004 (+ T033, its test, with the slice)
3. **The cards are Cards** — T005–T032, T034–T035 (the refactor, the re-expressed tests and the browser check)
4. **The words, again** — T036–T038

CI owns the version: `package.json` is never bumped by hand.

### Incremental Delivery

1. The entity lands on its own, tested, with the app still on `IntroCard` — the suite stays green.
2. The refactor lands: the cards are `Card`s, the browser check proves them unchanged, and the rules are proved in node.
3. The words are checked against the code and the whole gate runs.

---

## Notes

- [P] tasks touch different files and have no unfinished dependencies.
- The card's own tests change **because its type changed by design**; every test of a rule outside the card passes **unmodified** — that is the regression proof, and the browser check proves what a person sees.
- No new dependency, no new port, no new persistence, no new user-facing option.
- Commit after each task or logical group; stop at a checkpoint to verify a story on its own.
