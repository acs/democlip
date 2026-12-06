---
name: UI strategy
description: How DemoClip's interface behaves as the room changes — a phone, a tablet, a desktop — and the rules a new control follows so it is usable in all of them. The three axes (pointer, width, height), the named rooms (coarse, medium, narrow, compact, short, wide), the floors that never give (a 44px finger's target, the picture, the timeline), what gives when space runs out and in what order, and progressive interfaces (enhancement upward, disclosure downward). Use when adding or changing a layout, a breakpoint, a media query, or a control's size or placement; when a change must work on a phone, a tablet and a desktop; and when reviewing such a change.
---

# UI strategy

The interface is **one shell** read at many sizes, not a layout per device. The smallest
room — a phone — is the **floor**, and a bigger room **adds**. That is the whole idea:
**progressive interfaces**, enhancement upward and disclosure downward. The colours, the
shape and the two themes are the **Visual style** skill's subject, not this one;
**[`docs/UI-STRATEGY.md`](../../docs/UI-STRATEGY.md) is the map** — the axes, the rooms, the
floors and the order things give in. Read it before a layout change.

## The rules

- **A device is a room, not a name.** The layout is decided on three axes — the **pointer**
  (`pointer:coarse`), the **width** and the **height** — never by guessing "phone" or
  "desktop". A wide tablet is a coarse pointer; a narrow desktop window is not. Orientation
  is only the width and the height at once.
- **A room is a floor, not a ceiling.** A rule is written at the *smallest* room it is true
  for (`compact` is also `narrow`, `medium` and `coarse`), and a taller room inherits it.
  The names are `coarse`, `medium`, `narrow`, `compact`, `short`, `wide`.
- **A finger's target is 44px tall** on a coarse pointer, and at least 40px wide where its
  label is dropped for its icon. A row that cannot hold its controls **wraps**; it does not
  shrink a target past the floor.
- **Three things never give**: a finger's target; the **picture** (a floor of about 110px,
  even a phone on its side); the **timeline** (compacted or scrolled, never out of reach).
- **Space is given up in order**: decoration → a label → the spread → the rows wrap → the
  picture shrinks *to its floor* → a control moves one step into a menu. A control that
  reaches the last step with nothing left to give is a design problem, taken to the person
  — not solved by shrinking a target.
- **A drawn control is a target too**: a canvas affordance (an annotation's grips, its ×,
  its copy, its settings) gets a finger's slop, and that slop must be smaller than the gap
  between two of them, or a press is taken by the wrong one.

## Proving a layout change

Drawn, so a build says nothing. Prove it the **Verification** skill's way: on the running
app, at a phone, a tablet and a desktop width — and a phone **on its side** when the change
touches the shell — by **asking the browser what it computed**: a control's own box (44 tall
on a coarse pointer), the picture's floor, whether the scene overflows. `e2e/checks/smoke.spec.ts`
holds these: a portrait phone, a landscape phone and a touch screen. A layout that only
looks right is not proved.
