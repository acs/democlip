# Feature Specification: Branding Cards as a Card Entity

**Feature Branch**: `cards-refactor`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Create the Card entity which will have a background with opacity and annotations. It will be used to implement the current init and end cards in the video branding."

## Clarifications

### Session 2026-11-30

- Q: How far should the Card entity go — a behaviour-preserving refactor, or also a configurable background/opacity? → A: **Refactor only.** The title card and the final card keep today's look and behaviour exactly. The entity carries the current background (a held frame of the recording) at its half-strength opacity and the cards' current content; no new option reaches the person.
- Q: What counts as the card's annotations? → A: **The mark and the words.** Everything drawn over the background is an annotation of the app's own kinds — the logo as an image annotation and the title/description/day lines as text annotations — so the Card's annotations are the whole of its content.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The branding cards a person watches and exports are unchanged (Priority: P1)

A person records a clip, opens its settings and turns **add to video** on, gives it a title,
a description and a URL, and picks a logo. In the review the clip opens with the **title
card** — its logo above its title and description over a frame of the recording — and closes
with the **final card** — its logo, its URL and the day line over the same frame. Every file
they export, and every video they publish, carries the same two cards, at the same moment,
looking exactly as they did before this change.

**Why this priority**: The cards are the clip's branding and the whole point of the entity is
to keep them working while describing them in one place. If the entity changed what a person
sees, it would have failed. This is the deliverable; everything else supports it.

**Independent Test**: With a clip carrying a title, a description, a URL and a logo and **add
to video** on, play the review and export both the WebM and the MP4 (and publish once) — the
head card and the end card show the same frame at the same strength, with the same words and
the same mark, for the same two seconds each, in the review and in every file. Then turn **add
to video** off and confirm neither card is shown or written.

**Acceptance Scenarios**:

1. **Given** a clip with a title, a description, a URL and a logo, and **add to video** on, **When** the review plays from the start, **Then** the title card shows the logo above the title and description over the recording's middle frame at half strength, for two seconds.
2. **Given** the same clip, **When** the review reaches the end, **Then** the final card shows the logo, the URL and the day line over the same frame at the same strength, for two seconds.
3. **Given** the same clip, **When** it is exported as WebM, as MP4, and as the file for editing, **Then** each file opens with the title card and closes with the final card, identical to the review.
4. **Given** the same clip published to Bluesky or YouTube, **When** the published video is watched, **Then** it opens with the title card and closes with the final card.
5. **Given** a clip whose **add to video** is off, **When** it is reviewed and exported, **Then** neither card appears, even when the clip has a logo or a title.
6. **Given** the clip carries the same logo on both cards, **When** either card is shown, **Then** the mark is scaled to its own proportions and never stretched.

---

### User Story 2 - A card is one thing, described in one place (Priority: P2)

A maintainer changes how a branding card looks — the frame it holds, how strongly that frame
shows, or what is drawn over it — and finds the whole of it in one entity rather than split
between a value that holds the words and a renderer that decides the background's strength
and draws the mark by hand. The review and every export read the same description, so they
cannot drift apart.

**Why this priority**: The card is currently described in several places at once, which is how
its background strength, its mark and its words can come to disagree. One entity is the value
of the refactor and the seam a future card format would vary; it is not needed for the cards to
keep working, so it follows US1.

**Independent Test**: Read the card's description and point its background, its opacity, its
mark, its words and its duration to the one entity. Change the opacity in that one place and
confirm both the review and an export follow it, with no second edit in a renderer.

**Acceptance Scenarios**:

1. **Given** the Card entity, **When** its parts are read, **Then** its background, the opacity it is laid at, its annotations and its duration all belong to the one entity.
2. **Given** a change to the card's background opacity in the entity, **When** the clip is reviewed and exported, **Then** both show the new strength with no other change.
3. **Given** the title card and the final card of a clip, **When** their types are read, **Then** both are instances of the one Card entity, with no second card type.
4. **Given** the card's content, **When** it is read, **Then** the mark is an image annotation and the words are text annotations, of the kinds the app already has.

---

### User Story 3 - A card's rules are proved without a browser (Priority: P3)

A maintainer proves a card's rules in a terminal: that a card with no time to be shown in is
no card, what its background and its strength are, which annotations it carries, and how long
it lasts. The drawing itself stays in the view, and the rules do not reach for a canvas.

**Why this priority**: The project's rule is that a rule in the domain is proved by a unit test
in node; the entity is only worth introducing if its rules are testable there. It is the
completion of the refactor, not a new behaviour.

**Independent Test**: Run the unit suite with no browser and no dev server; the Card entity's
rules — no time means no card, the background and its strength, the annotations it carries, the
duration — pass or fail there. Then run a browser harness for the drawing.

**Acceptance Scenarios**:

1. **Given** the Card entity, **When** a card is built with no time to be shown in, **Then** the result is no card.
2. **Given** a card built from a clip's branding, **When** its background, opacity, annotations and duration are read, **Then** each is what the rule decided, in node, with no browser.
3. **Given** the drawing of a card, **When** it must be proved, **Then** it is proved by a browser harness rather than by a unit test.

---

### Edge Cases

- **A title but no logo, or a logo but no title**: the card shows what it has and invents nothing; the entity carries empty content rather than a placeholder.
- **A final card with no URL**: it shows the logo and the day line alone, as today.
- **A sound-only clip**: it has no picture for a card to be drawn on, so it yields no card at all — not an empty one.
- **A card with no time to be shown in** (a duration of zero or less): it is no card.
- **A clip with nothing kept to draw a background from**: the background falls back as it does today rather than the card failing.
- **A very long title or description**: the words still land wholly on the picture; the layout rule is unchanged, only where it lives may move.
- **A logo the app does not serve**: it is refused, as today, so no export waits on a mark that will not draw.
- **Both cards at once**: the title card and the final card share the same background frame and the same strength, as today.
- **A card whose annotation geometry needs a browser fact** (a text's measured width, a mark's own proportions): the fact is supplied to the card rather than measured inside it, so the entity never touches a canvas.
- **The review and an export of the same clip**: they draw a card through the same one path, so they cannot differ.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST represent a branding card as one entity that holds, together: its **background**, the **opacity** the background is laid at, the **annotations** drawn over it, and **how long it lasts**.
- **FR-002**: A card's background MUST be a frame of the recording the card belongs to, and the opacity MUST be the card's own fact — held by the card, not decided by the renderer.
- **FR-003**: A card's content MUST be expressed as annotations of the app's own kinds: the mark as an image annotation and the words as text annotations. No new annotation kind is introduced.
- **FR-004**: The clip's **title card** and **final card** MUST both be instances of the one Card entity; there MUST NOT be a second card type.
- **FR-005**: The **title card** MUST carry the clip's title and description as its words and the clip's logo as its mark; the **final card** MUST carry the clip's URL as its words and the clip's logo as its mark; each MUST carry the day line under its words.
- **FR-006**: Whether a clip wears its cards MUST follow the clip's **add to video** switch alone; a logo or a title on its own MUST NOT produce a card.
- **FR-007**: A clip with no picture MUST yield no card, because a card is drawn over a picture.
- **FR-008**: A card with no time to be shown in MUST be no card.
- **FR-009**: The Card entity MUST run without a browser: it MUST NOT measure text, touch a canvas, or use any browser API.
- **FR-010**: Where an annotation's geometry depends on a browser fact — a text's measured width, a mark's own proportions — that fact MUST be supplied to the entity from outside it rather than computed inside it.
- **FR-011**: The review and every export MUST draw a card through the same one drawing path, so the card a person watches and the card written into a file cannot differ.
- **FR-012**: The change MUST NOT alter what a person sees: for the same clip, the title card and the final card in the review and in every export MUST keep the same frame, the same opacity, the same words, the same mark and the same duration as before the change.
- **FR-013**: The existing unit tests MUST pass unmodified; a test that must change MUST be a deliberate behaviour change, stated in the change.
- **FR-014**: The word **card** MUST be written into `docs/GLOSSARY.md` before it appears in code, and the glossary's **title card** and **final card** entries MUST name the entity; the documents that own the words, including the ontology, MUST be kept in step so their check passes.
- **FR-015**: The change MUST be delivered as its own pull request, leaving the app working; the version MUST NOT be bumped by hand — CI owns it.
- **FR-016**: What is drawn MUST be proved by a temporary browser harness on the dev server — the review and at least one export — and the harness MUST be deleted before the commit.

### Key Entities *(include if feature involves data)*

- **Card**: the new entity. One value that holds a **background**, the **opacity** the background is laid at, the **annotations** drawn over it, and **how long it lasts**. The clip's title card and final card are both instances of it.
- **Background**: the frame a card holds — a moment of the recording — together with the strength at which it is laid down, so the branding reads over it.
- **Title card**: the head of the clip's **timeline**, a **Card** built from the clip's branding, shown in the review and written into every export.
- **Final card**: the end of the clip's **timeline**, a **Card** built from the clip's branding, the title card's twin.
- **Branding**: the clip's own facts a card is built from — its **title**, **description**, **URL** and **logo** — and the **add to video** switch that asks for the cards at all.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the same clip, the title card and the final card in the review and in every exported file are identical — frame, opacity, words, mark and duration — to what they were before the change; a person sees zero difference.
- **SC-002**: 100% of the existing unit tests pass without being rewritten; a test that had to change is a stated, deliberate behaviour change.
- **SC-003**: A card's background, its opacity, its annotations and its duration are all held by the one entity; zero of them remain in a renderer as a second copy.
- **SC-004**: The Card entity's rules are proved by unit tests that run in node with no browser; the drawing is proved by a browser harness.
- **SC-005**: Both branding cards are instances of the one entity; the count of separate card types is one.
- **SC-006**: With **add to video** off, zero cards are shown or written; a sound-only clip yields zero cards; a card with no time to be shown in yields no card.
- **SC-007**: The word **card** is in the glossary before the code, and the title-card and final-card entries name the entity; the words' own check passes.
- **SC-008**: The change ships as one pull request that leaves the app working, and CI bumps the version.

## Assumptions

- **This is a behaviour-preserving refactor.** The cards look and behave exactly as today; the entity is introduced so a card is described in one place and can be varied later. The backlog's "card templates" direction — a clip choosing a card's format — is the reason the entity is worth having, but it is **not** part of this change.
- **Today's implementation, which this change re-expresses.** One value, `IntroCard` (`src/domain/clip/IntroCard.ts`), holds the words, the day line, the duration and the logo's name. The background is the recording's middle frame laid at `CARD_BG_ALPHA` (half strength) by `src/ui/exporting/card-render.ts`; the words become text annotations in `src/ui/exporting/intro-text.ts`; the mark is drawn directly, not as an annotation. This change moves the whole description of a card — its background, its opacity, its annotations and its duration — into the one entity, and the mark becomes an image annotation.
- **The entity is a domain value; the drawing stays in the view.** A concept with rules is a class in `src/domain/` (the constitution's second principle), and what is drawn is drawn by the view. The domain may not measure text, so the text layout, which needs the font, is supplied to the entity from where the font is measurable — exactly as the text kind already takes a measured width.
- **The card is derived, not stored.** It is built from the clip's branding at review and export time, as today. It is not written with the clip and does not round-trip in the sidecar; persisting a card is out of scope.
- **The cards keep their current shape.** Two seconds each, the recording's middle frame, laid at half strength, the day line under the words. No duration, frame, strength or arrangement changes.
- **No new user-facing option.** No new clip property, no card chooser, no card-format setting; those belong to the future direction the backlog records.
- **No new annotation kind.** The card's annotations use the existing image and text kinds.
- **The automation surface and the stored clip's shape are unchanged.**
- **The version is CI's.** `package.json` is not bumped by hand.

## Dependencies

- The existing card value and its drawing: `src/domain/clip/IntroCard.ts`, `src/ui/exporting/card-render.ts`, `intro-text.ts`, `logo-rect.ts`, `logo-image.ts`.
- The branding rule and its wiring: `introFor()` / `outroFor()` (`src/ui/exporting/intro.ts`) and the export plan's `intro` / `outro` (`src/domain/clip/ExportPlan.ts`), read by the review's playback, the timeline strip, the offline encoder and both publish flows.
- The annotation family — the image and text kinds and the one annotation layer — which draws the card's annotations as it draws any other.
- `docs/GLOSSARY.md` and the ontology, which the constitution keeps in step before the code.
