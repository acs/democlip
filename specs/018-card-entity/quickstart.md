# Quickstart: Card Entity

How to see the feature work once it is built. The Card's rules are unit-tested in node; the card —
**drawn**, so a browser's business — is read back from the review's preview and from an exported
file in the end-to-end suite; and whether it **looks** right is a person's own review, stated here
rather than hidden.

This is a behaviour-preserving refactor, so "it works" means the cards a person sees are **exactly**
what they were: the same frame, at the same half strength, with the same words and the same mark,
for the same two seconds each, in the review and in every file.

## Prerequisites

```bash
npm install
```

Nothing else: a card needs no new dependency, no file, no device and no network. It is built from
the clip the app already has and the marks the app already serves.

## The rules, in node

```bash
npx vitest run src/domain/clip/Card.test.ts
npx vitest run src/domain/clip/ExportPlan.test.ts src/application/export-clip.test.ts
npx vitest run src/ui/exporting/intro.test.ts src/ui/exporting/logo-rect.test.ts
```

Expected:

- `Card.of({ at, opacity }, annotations, 2)` is a card holding that background, those annotations and
  that duration; `Card.of(…, 0)` and `Card.of(…, -1)` are **null** — a card with no time to be shown
  in is no card.
- The card's background opacity is normalised by the shared rule; `CARD_BG_OPACITY` is half strength.
- `introFor(clip)` is **null** until the clip's **add to video** switch is on, and **null** for a clip
  with no kept picture; with the switch on it is a card of two seconds whose background is the middle
  kept frame, whose words are the title, the description and the day line, and whose mark is the
  clip's logo.
- `outroFor(clip)` is the twin: the clip's URL as the headline, no description, the day line, the
  same mark and the same background.
- The mark's rectangle keeps the logo's proportions and is centred in the logo row; a very wide mark
  is bounded by the picture's width, never stretched (`logo-rect.test.ts`, unmodified).
- The plan lays the timeline out by the card's seconds (`introSeconds`/`outroSeconds`), and a
  sound-only clip yields no card.

Every `Arrow`, `ImageAnnotation`, `TextAnnotation`, `SoundAnnotation`, `AnnotationSet` and `Clip`
test passes **unmodified** — the regression proof that nothing outside the card changed. The card's
**own** tests (`Card.test.ts`, `intro.test.ts`, `ExportPlan.test.ts`, `export-clip.test.ts`,
`export-video.test.ts`, `publish-*.test.ts`) are re-expressed because the card's type changed by
design; no test of a rule outside the card changes.

## The card, in a browser

```bash
npm run test:e2e -- e2e/checks/export.spec.ts --grep "card"
```

The check walks the person's story. It seeds a take, gives the clip its words and a logo, turns
**add to video** on through the panel as a person would, and then reads the real page and the file:

1. **The head card is drawn** — the preview's first card frame carries the clip's words and mark over
   a dimmed frame, and the frame is far more lit than the take's own first frame.
2. **The file carries it** — exporting and decoding the file shows the same head card and the same
   final card, at the same moment, with the same words and mark as the review; the takes are
   unchanged (the recording is never re-encoded) and the file's duration is the two cards plus the
   kept recording.
3. **The strength is unchanged** — the frame under the words is at half strength, as before the
   change.
4. **The switch gates it** — with **add to video** off, neither the review nor the file shows a card.

## In the app, by hand

```bash
npm run dev
```

Open the address Vite prints. Then:

1. Record or import a short clip and open its settings.
2. Give it a **title**, a **description**, a **URL** and a **logo**, and turn **add to video** on.
3. Play the review from the start: the **title card** opens it — the logo above the title and
   description, over the recording's middle frame, for two seconds. Play to the end: the **final
   card** closes it — the logo, the URL and the day line over the same frame.
4. Export **WebM** and play the file: the same two cards, at the same place, looking exactly as they
   do in the review.
5. Turn **add to video** off: both cards are gone from the timeline, the review and every file.
6. Clear the logo: the cards keep their words and lose only the mark; clear the words: the cards keep
   the day line.
7. Cut a strip out of the middle of the recording and play the card again: the backdrop is the middle
   of what is **left**.

## What no check can do

- **The look** — whether the half-strength frame reads well under a particular clip's words and
  mark — is a person's judgement on their own recording. The checks prove the card is there, at the
  same strength, with the same words and mark, and that the file matches; they do not judge taste.
- **A real screen share** — untouched by this feature, and still the person's to run, exactly as the
  app already states for the recorder.
- **A real publish** — the publish flow is checked with its service stood in for; a card on a YouTube
  video or a Bluesky post is the same export path, and a real upload and playback is a person's
  session.

## After the change

```bash
npm run lint && npm run typecheck && npx vitest run && npm run build
npm run test:e2e
npm run ontology:check
```

The end-to-end suite is the final gate: the card check passes, and the export, publishing, capture,
watermark, timeline and agent checks still pass, since a clip whose cards are unchanged is unchanged
everywhere else.
