# Contract: Card Entity

The app is a browser application: its contracts are the **picture it draws**, the **files it
writes**, and the **values** its layers exchange. This file names what those must be for the
feature; it does not restate the rules, which are in [data-model.md](../data-model.md).

## The picture

A **card** is a frame of the recording, held still and laid down at the card's own strength, with
the clip's branding drawn over it. Two cards exist: the **title card** at the head of the timeline
and the **final card** at its end. The picture is **unchanged** by this feature.

| part | contract |
|---|---|
| the background | the recording's **middle kept frame**, held still, laid over black at the card's opacity (`CARD_BG_OPACITY`, half strength) — the same frame for both cards, past any opening transition |
| the mark | the clip's **logo**, scaled to its own proportions and never stretched, centred in the logo row; drawn with a drop shadow so it reads over whatever frame the card holds; nothing when the clip wears no logo, or when its file will not load |
| the words | the **title** and **description** on the title card, the **URL** on the final card, and the **day line** (the day it was made and the app's name) under both — centred in the room the mark leaves, each line wholly on the picture |
| the two cards | the same frame, the same strength, the same mark; the words are what differs |
| the length | each card is held for its own seconds (two), then the recording begins (title) or the timeline stops (final) |
| the review and the file | the **same** drawing: the review, the strip's card cells and every export go through the one card renderer |
| no picture | a **sound-only** clip has no card: there is nothing to draw one over |
| the switch | nothing is drawn until the clip's **add to video** switch is on; a logo or a title on its own draws no card |

## The file

Every output that writes the timeline writes the cards, and nothing about the file changes.

| output | contract |
|---|---|
| the WebM and MP4 downloads, the YouTube upload and a published post | the same two cards, at the same place, with the same frame, strength, words and mark as the review |
| the export that carries its annotations **beside** it | the cards are still **drawn** into the file's picture — they are the clip's own branding, not a placed annotation — and the sidecar carries none of them |
| the recording | unchanged: the takes are not re-encoded, and the cards are stretches of the timeline, not bytes of a take |
| the file's duration | the two cards' seconds, plus the kept recording — the plan's layout is untouched |
| a sound-only file | no card, as today |

## The branding rule

The one place a card is built from the clip. Both the review and the export ask it, so they cannot
disagree.

| call | contract |
|---|---|
| `introFor(clip, when?)` | the clip's **title card**, or **null** when the clip asks for none (the switch off), has no kept picture, or has no size. Its background is the middle kept frame at the card's opacity; its words are the title, the description and the day line; its mark is the clip's logo |
| `outroFor(clip, when?)` | the clip's **final card**, or **null** as above. Its words are the URL (the headline) and the day line, and nothing else the clip says about itself; the same mark and the same background |
| `when` | the day the card is made, which its day line says; the caller's own time |

## The `Card` value

| fact | contract |
|---|---|
| `background` | `{ at, opacity }` — the moment of the recording the card holds, and the strength it is laid at; both the card's own |
| `annotations` | the mark (an image annotation) and the words (text annotations), built by the view; the domain measures nothing |
| `seconds` | how long the card lasts |
| `Card.of(background, annotations, seconds)` | **null** when `seconds ≤ 0`; otherwise a card with the opacity normalised |
| purity | the value imports no view and no browser; the facts it cannot compute are handed in |

## The encoder port

| member | contract |
|---|---|
| `Frame.card` | the `Card` the frame is of, or null on an ordinary frame; the renderer draws it, the encoder reads its seconds and its background |
| `CardFrame` | retired: the encoder carries the domain `Card` |

## Keeping it

A card is **derived**: nothing about it is written with the clip, and nothing about it round-trips.
The clip's own facts — its title, description, URL, logo and **add to video** switch — are what is
kept, as they are today; a reload rebuilds the same cards from them. The mark's bytes live in the
in-memory picture store for the session, shared with the watermark; no store schema changes.
