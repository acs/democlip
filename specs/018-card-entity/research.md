# Research: Branding Cards as a Card Entity

Phase 0 decisions. Each is placed where the app's layers say it belongs: a card's rules and the
facts it holds in `src/domain/`, its look and the browser facts it needs in `src/ui/`, and the
surfaces it already has. The clarification settled two things, and they are marked: **a
behaviour-preserving refactor**, and **the mark and the words** as the card's annotations.

## A card is one domain value: background, annotations, duration

**Decision**: `Card` (`src/domain/clip/Card.ts`) is a value holding its **background** (the frame it
holds and the opacity it is laid at), the **annotations** drawn over it, and **how long it lasts**.
`Card.of(background, annotations, seconds)` returns **null** when `seconds ≤ 0` and otherwise a Card
with the opacity normalised. It replaces `IntroCard`, and the clip's title card and final card are
both instances of it.

**Why**: today a card is described in three places at once — the words, the duration and the logo's
name in `IntroCard`; the background's strength in `CARD_BG_ALPHA`, imported by both the renderer and
the encoder; and the mark drawn by hand in `card-render.ts`. The project's rule is that a concept
with rules is a **class named after the word** (`domain-model`), and the spec asks that a card be
one thing whose background, opacity, annotations and duration are found together. The entity is also
the seam a later card format would vary: a different background or arrangement becomes a variation
of the one entity rather than a second concept.

**Alternatives considered**: keep `IntroCard` and add a parallel `Card` — rejected: two card types
is the drift the spec forbids, and a caller could reach for either. Make the card a view-only object
— rejected: its rules (no time means no card; the background's opacity) would then have no node
test, against principle III. Keep the card as a pure content spec and lay it out in the view with no
entity — rejected by the clarification: the spec asks the card to hold its annotations.

## The Card is built by the view, and the browser facts are handed in

**Decision**: a card is **built by the branding rule** (`ui/exporting/intro.ts`, the view), which has
the clip and the browser facts. It reads the clip's picture size and the logo's proportions, lays the
words out as text annotations (one measurement, `intro-text.ts`) and the mark as an image annotation
(`logo-rect.ts`), and returns a `Card`. The domain measures nothing and touches no canvas.

**Why**: an annotation's geometry is in fractions of the picture, but a **text's** width is only
known once the font is measured, and a **mark's** rectangle only once its own proportions are known
— both browser facts. The project already solves exactly this for the text kind: `TextAnnotation`
takes a `measuredWidth` **measured in the view and handed in** (`domain-model`, "the view measures
and hands it in"). The Card follows that pattern at one level up: the value is pure, and the view
supplies what it cannot compute. Keeping the Card in the domain (rather than making it a view type)
keeps its rules testable in node, which is the point of the entity.

**Alternatives considered**: a `TextMeasurePort` the Card calls — rejected: the app's established
pattern is a measured number handed in, and a port would put a canvas-shaped collaborator behind a
value that is rebuilt on every clip change. Build the card at **draw** time only — rejected: the
export plan needs the card's duration and background to lay the timeline out and to fetch the still,
so the card must exist before the frame loop, as it does today. Put the content in the domain and
the layout in the view with no Card — rejected by the clarification (above).

## The background is the frame's moment and the opacity it is laid at

**Decision**: `CardBackground` is `{ at, opacity }`: `at` is the moment of the recording the card
holds — the **middle of the kept recording**, past any opening transition — and `opacity` is how
strongly that frame is laid over black (`CARD_BG_OPACITY`, the value `CARD_BG_ALPHA` held today).
Both the review and the encoder read the card's background; the still itself is fetched by each
caller (the review from the element, the encoder from the decoder) and drawn at the card's opacity.

**Why**: the strength is the card's own fact, and today it is a constant imported by two modules
that each draw the background — the renderer (`card-render.ts`) and the encoder
(`offline-encoder.ts`) — so a change to it is two edits that can drift. Moving it into the card
gives one home. The moment, too, is computed twice today — `clipFrameSource()` in the review and
`ExportPlan.cardSource()` in the plan — by two implementations of "the middle of the kept
recording"; the card holds the one answer, and both read it. The frame's **pixels** stay the
caller's, because the review has a `<video>` element and the encoder a decoder, and neither is the
card's business.

**Alternatives considered**: hold only the opacity and leave the moment to the caller — workable,
but it leaves the two implementations of the moment in place, which the spec's US2 asks to end.
Hold the frame's bytes — rejected: bytes in the domain, and a stale still after a reload. A
background that could be a colour or a picture — the future direction the backlog records, not this
change.

## The card's annotations are the app's own kinds: the mark and the words

**Decision**: a card's `annotations` are the **mark** as an `ImageAnnotation` and the **words** as
`TextAnnotation`s, drawn over the background. The mark is the clip's logo (an app-served file); the
words are the title and description on the title card, the URL on the final card, and the day line
under both.

**Why**: this is the clarification — the card's annotations are the whole of its content — and it
reuses the kinds the app already has, so no new kind is added and the one annotation layer draws
them. It also makes the card's content inspectable as annotations rather than as renderer-internal
state.

**Alternatives considered**: the **words only**, the mark the card's own field — the clarification's
other option, rejected by the person: the card's content would then be half annotations and half a
field. A new "card" kind — rejected: a card is not placed by a person over a stretch and is not
stored, picked or moved, so it is not a kind.

## The mark is an image annotation from the picture store, built from known proportions

**Decision**: the card's mark is an `ImageAnnotation` whose `imageId` is `logoPictureId(name)` — the
same entry the **watermark** already uses — built from the logo's **known proportions** (each
`Logo` in `ui/logos.ts` gains its own `width`/`height`) and the clip's picture aspect. The logo's
bytes are put into the **picture store** (`src/infra/images.ts`) by one shared step, used by both
the watermark and the card; the image kind draws the mark from there.

**Why**: an `ImageAnnotation` needs its rect and its picture's proportions to be built, and its
bytes to be drawn. The watermark has already solved both for the very same file: it puts the logo in
the picture store under `logoPictureId(name)` and builds an image annotation from the decoded
image's aspect. Adding the logos' proportions to the list makes the mark buildable **without a
decode**, so the card can be built and cached as soon as the clip has a picture — no async at build
time and no "rebuild once the logo loads". The picture store already draws nothing until its bytes
are there, exactly as it does for any image annotation, and the flows already load the logos before
the frames that need them (`prepare` before an export, `loadLogo` in the review). The list is data
and DOM-free, so a node test can read it.

**Alternatives considered**: keep the card's own decode (`logo-image.ts`) and build the mark only
once the image is decoded — rejected: the card would be built without its mark and would have to be
rebuilt asynchronously, a timing the review and the export would each have to get right. Keep the
mark drawn directly by the card renderer (as today) with the `imageId` unused — rejected: the mark
would be an image annotation in name only, and the image kind's drawing (and the picture store) is
what makes it one in fact. A second copy of the logo in the store under a card-specific id —
rejected: one file, one entry, shared with the watermark.

## The mark's shadow is the card renderer's

**Decision**: the card renderer draws the mark with the drop shadow it has today
(`rgba(2,3,8,0.72)`, blurred from the picture's height) and the words through the annotation layer
without one. The shadow is not a property of the image kind.

**Why**: the shadow exists so the mark reads over whatever frame the card holds, and it is part of
what a person sees — the refactor must not change it. It is the **card's** look, not an image
annotation's: a picture a person places must not gain a shadow, and the watermark's mark reads
without one. Drawing the mark with the shadow in the one place that draws a card keeps the change
local and every other image annotation untouched.

**Alternatives considered**: add an optional `shadow` to `ImageGeometry` so the image kind draws it
— workable and keeps a single `drawAnnotations` call, but it puts a look flag in the domain for one
caller, when the card renderer already owns the card's look. Drop the shadow — rejected: it is a
visible change, and the spec's FR-012 keeps the same mark. A second "card mark" kind — rejected: no
new kind is wanted.

## The words stay text annotations, measured once

**Decision**: the words are built as `TextAnnotation`s by `intro-text.ts`, unchanged: the title, the
description (wrapped, a typed break kept) and the day line, laid out in the room the mark leaves
(`LOGO_SPACE`) and centred, with the width measured once for a face and a picture size and cached.

**Why**: the words are already annotations of the app's own kind and already measured in one place;
the refactor moves *where the list lives* (the card), not how it is made. The measurement needs the
font, so it stays in the view.

**Alternatives considered**: measure per frame — rejected: the existing cache exists precisely to
avoid that. Move the layout into the domain — rejected: it needs the font.

## `IntroCard` retires; the plan and the encoder carry the `Card`

**Decision**: `IntroCard` is deleted. `ExportSettings.intro/outro`, `ExportPlan.intro/outro` and
`ExportRunOptions.intro/outro` are `Card | null`. `EncoderPort.Frame.card` carries the `Card`, and
`CardFrame` — the title/description/stamp/logo shape — retires; the encoder reads
`card.seconds`/`card.background` and the renderer draws the `Card`. The branding rule's
`introFor`/`outroFor` return `Card | null`; `cardNow`/`outroNow` return `Card | null`.

**Why**: the plan only ever used a card for its **duration** (to lay the timeline out) and now also
for its **background** (to fetch the still); the encoder only ever used it for the duration and the
background. Since `Card` is a domain value, the application layer may carry it directly, and the
parallel `CardFrame` — which existed to keep the view's shape out of the port — is no longer needed.
One type from the clip to the file is the point of the entity.

**Alternatives considered**: keep `CardFrame` and translate — rejected: a second shape for the same
thing, and it would drop the card's background and annotations on the way to the renderer. Keep
`IntroCard` as a content spec and add `Card` for the drawing — rejected: two card types (above).

## Behaviour preservation, and the proof

**Decision**: what a person sees is unchanged — the same middle frame, at the same half strength,
with the same words and the same mark, for the same two seconds each, in the review and in every
export (WebM, MP4, the file for editing, and a publish). The Card's rules are proved in node
(`Card.test.ts`, `ExportPlan.test.ts`, `export-clip.test.ts`); the drawn card is proved by a
committed check in `e2e/checks/` that reads the review's card and an exported file's card back and
shows they agree and are unchanged; the rest of the suite — the annotation family, the clip, the
cuts — passes **unmodified**. The card's own tests are re-expressed, and that is said out loud: the
type changed, the behaviour did not.

**Why**: the `verification` skill asks for a node test per rule and a browser check for what is
drawn; the `domain-model` skill's refactor proof is the old tests passing unmodified. A card's
`IntroCard` tests cannot pass unmodified once the type is replaced, so they are rewritten with the
entity — and the visible-behaviour check is what proves the refactor, not the old card tests.

**Alternatives considered**: claim the old card tests as the proof — impossible: the type changed.
A temporary `verify-*.html` harness — the `verification` skill keeps what is drawn in the committed
suite; the card is read back from the preview and from a file there.

## What is deliberately not changed, and where a later refinement goes

**Decision**: the **takes**, the **cuts**, the **export plan's layout**, the **watermark**, the
**clip properties**, the **profiles**, the **clip store**, the **annotation sidecar** and the
**automation surface** are untouched. No new user-facing option, no new clip property, no card
chooser. The entity is the seam a later **card format** — a clip choosing a card's background or
arrangement — would vary: rules in `domain/`, one renderer per id, a register, and a clip property
saying which, as the backlog's "card templates" note describes.

**Why**: the spec bounds this change to a behaviour-preserving refactor, and every item above would
either change what a person sees or add a mechanism where the entity alone is enough. The backlog's
direction is recorded as the reason the entity is worth having, not as work in this change.

**Alternatives considered**: ship a configurable background or a card chooser — rejected by the
clarification (refactor only). Persist the card with the clip — rejected by the spec: a card is
derived, and nothing about it needs keeping.
