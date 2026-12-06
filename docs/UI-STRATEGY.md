# The UI strategy

How the interface behaves as the **room** changes — a phone, a tablet, a desktop — and the
rules a new control follows so it is usable in all of them. The **colours, the shape and the
two themes** are the [Visual style](../.agents/skills/visual-style/SKILL.md) skill's subject
and [`docs/STYLE.md`](STYLE.md)'s; this is the **layout and the interaction** beside it. The
values are `web/styles.css`; this page is the map of how it is arranged. It is the **single
source of truth** for the strategy — the **UI strategy** skill points here rather than
restating these rules.

The interface is built one way and read at many sizes. The smallest room is the **floor** —
a phone — and a bigger room **adds**: a label, a spread, a bigger picture. Nothing is
*removed* as the room grows, and nothing a finger must touch is *dropped* as it shrinks.
That is the whole of the strategy: **progressive interfaces** — enhancement upward, and
disclosure downward.

## One shell

DemoClip is one screen, and it stays one screen in every room: a **header**, the
**picture**, the **controls** and the **timeline**, in a column. There is no "mobile
layout" and no "desktop layout": the same shell adapts, and every rule below says what it
adapts *to*. A view that needs a second shape is the exception, and says so.

## Devices are rooms, not names

A phone, a tablet and a desktop are not three layouts. They are three sizes of one, and the
size that decides the layout is measured on **three axes**, not one:

- **the pointer** — a finger, or a cursor. A finger needs about **44px** to land a press; a
  cursor needs nothing of the sort. This is the one axis a stylesheet reads directly
  (`pointer:coarse`), and the one a `width` query can never stand in for: a wide tablet is
  a coarse pointer, and a small laptop window is not.
- **the width** — how much fits on a line. It decides whether a control shows its **label**
  or only its **icon**, whether the three columns **spread** or close to a centred row, and
  how many controls share the record row.
- **the height** — whether the whole screen fits. It decides whether the picture keeps its
  floor and the timeline stays in the window, or the scene **scrolls**.

**Orientation is not a fourth thing.** A phone held on its side is simply *short and wide* —
the two axes at once — and the rules for each already cover it.

## The rooms

A small named scale, so a rule can say which room it is for rather than quoting a number.
These are the numbers in `web/styles.css` today.

| room | read as | what it is | what changes here |
|---|---|---|---|
| **coarse** | `pointer:coarse` | the pointer is a finger | every control grows to 44px tall |
| **medium** | `max-width:1024px` | a tablet, a small laptop, a phone lying down | Import and Export drop to their icons |
| **narrow** | `max-width:700px` | a tablet in portrait, a phone in landscape | the sources drop to their icons |
| **compact** | `pointer:coarse and max-width:520px` | a phone in portrait | the record row shares one line, icon-width |
| **short** | `max-height:560px` | a phone on its side | the rows compact; the picture keeps its floor |
| **wide** | `min-width:1025px` | the desktop | every label shows, the three columns spread |

A room is a **floor, not a ceiling**: a `compact` phone is also `narrow`, `medium` and
`coarse`, and every one of those rules applies. Write a rule at the *smallest* room it is
true for, and let the taller rooms inherit it.

## The floors

Whatever the room, three things hold — they are not traded for anything:

- **A finger's target is 44px tall** on a coarse pointer, and wide enough to hold what it
  shows — about **40px** where a label's icon stands in for it, about **34px** for an icon
  alone. The **height** is the floor; the **width** is what the row can spare, and a row
  that cannot hold its controls at their icon-width **wraps** rather than shrink past it.
- **The picture keeps a floor.** A phone on its side still shows a picture (about 110px
  tall), not a line. The crop, the annotations and the webcam bubble are all drawn on it,
  and a picture too small to aim on is no picture.
- **The timeline stays reachable.** It may be compacted, and the scene may scroll, but the
  timeline — the one place a clip is cut — is never cut off.

A drawn control on the canvas — an annotation's grips, its ×, its copy, its settings — is a
target too, and follows the same floor: the touch slop that catches a finger (24px) must be
smaller than the gap between two of them, or a press is taken by the wrong one.

## What gives, in order

When a room runs out of space, it is given up in this order. The first thing that *can* go,
goes — so the things a person came for are the last to move.

1. **Decoration** — the corner marks, the pulsing rings, the decorative dots.
2. A control's **label**, for its icon.
3. The **spread** — the three columns close to one centred row.
4. A control's **width**, down to its icon's — the row staying **one line**.
5. The **rows wrap** — the record row drops its actions to a second line, centred.
6. The **picture shrinks**, but only to its floor.
7. A control **moves one step** — into a row, then into an overflow menu.

And never, in any room: a target under the floor; the picture as a line; the timeline out of
reach. When a control reaches step 7 and there is nothing left to give, that is a **design
problem**, and it is taken to the person rather than solved by shrinking a target.

## Rules for a new control

- It is **a control** by the Visual style rules, and it is **a finger's target** in a coarse
  room. Both, always.
- It is designed in the **smallest room first**. If it cannot be *reached* on a phone, the
  design is wrong, or it belongs in a menu — not in a smaller button.
- It **gives its label up before its place**: a word is worth less than a reachable target.
- It **does not add a second row that pushes the picture out**; it wraps, or it moves down
  the list above.
- It is **proved where it is drawn**: a layout rule is pinned by a browser check that reads
  the control's own box (the [Verification](../.agents/skills/verification/SKILL.md) skill),
  never by eye.

## Proving a layout change

Drawn, so a build says nothing. Prove it the
[Verification](../.agents/skills/verification/SKILL.md) skill's way: on the running app, at a
phone, a tablet and a desktop width — and a phone **on its side** when the change touches the
shell — by **asking the browser what it computed**: a control's own box (44 tall on a coarse
pointer), the picture's floor, whether the scene overflows. `e2e/checks/smoke.spec.ts` holds
these: a portrait phone, a landscape phone and a touch screen. A layout that only looks right
is not proved.

## Where the numbers live

`web/styles.css` is the whole of it — the tokens at the head (`:root` and the light
override), the shell (`── SCENE ──` through `── TIMELINE ──`), and the responsive rules as
media queries in one place near the end, with the finger's-target block at the foot of the
file so it carries over every area's own rule. A new rule that is about a **room** belongs
there, beside the others of its kind; a rule about a *thing* belongs with that thing.

## Where this is going

The strategy above is what the interface does today; these are the rooms still thin, and
what closing each one buys.

- **The empty state.** Before a clip exists the timeline is hidden but still holds its
  height, so the first screen carries dead space it does not need. Collapsing it hands that
  room to the picture — and the first screen is the only impression a new person gets.
- **The browser's own chrome.** The scene is fixed to the *layout* viewport, so the foot of
  the timeline can sit behind a phone's bottom bar, and nothing accounts for a notch. This
  is a **correctness** gap on a real phone, not a polish one.
- **The mobile header.** At 44px it wraps to two lines on a phone narrower than about 380px
  — the logo on one line, the controls on the next. A deliberate mobile header (an overflow
  menu, or the mark alone with the name dropped) is a **branding and layout decision**, and
  the first genuinely *progressive* step in the app: a control that moves one step down the
  list above, rather than wrapping in place.
- **The landscape targets.** A phone on its side gets the same 44px targets by compacting
  the short rows, rather than shrinking a target — the floors holding in the last room that
  did not have them.
