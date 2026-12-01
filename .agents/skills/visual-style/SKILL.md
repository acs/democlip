---
name: Visual style
description: How DemoClip's interface is styled — the CSS-variable token set in web/styles.css (a control is the scene colour, never white), one rounded-rectangle shape for every control (the record button's circle and a colour swatch's dot the two exceptions), a tone as ink and border rather than a fill, the brand red, and the dark/light themes. Use when changing a button, a panel, a colour, a radius, or anything in web/styles.css, and when reviewing a style change.
---

# Visual style

The interface is one set of **CSS variables**, and everything reads them. The values
live in `web/styles.css` — the `:root` block (dark, the default) and the
`[data-theme="light"]` overrides. **[`docs/STYLE.md`](../../docs/STYLE.md) is the map of
them** — the token table, the roles and the two themes; read it before a style change.

The **mark and the name** are the sibling **Branding** skill's subject, not this one.

## The rules

- **A control is the scene colour, never white.** A button's surface is `--control`,
  which is literally `var(--bg)`, so it reads as part of the app and not a lit panel; a
  hover step (`--control-hover`), a hairline (`--control-line`) and a label
  (`--control-text`) set it apart, and `--control-shadow` lifts the ones over the
  picture. Every button wears these. A button with a colour of its own is the exception
  the rule forbids.
- **One shape: the rounded rectangle.** Every control wears it, however used — two
  tokens carry it, `--radius` (`9px`) the ordinary one and `--radius-sm` (`5px`) for a
  key under about 22px, where 9px would round it back into a circle. A capsule is not in
  the set. Two deliberate exceptions: the **record button** keeps its **circle** (the
  brand), and a **colour swatch** stays a **dot** (it shows a colour).
- **A tone is identity, not decoration.** The five `--tone-*` name profiles and
  projects: a row's **badge is a fill** of the tone, a toolbar **pill wears it as ink
  and border** on the control surface — never a fill. The light theme restates them
  deeper.
- **The brand red is the record button's red.** `--brand-red` follows `--crimson`; the
  light theme deepens it so the small links still read. `--blue`/`--green`/`--amber`
  are signals (a link and publish, a good state, a warning) — they are not button
  colours.
- **Two themes, one token set.** Dark is `:root`, light is the `[data-theme="light"]`
  override block, applied to `<html>` by `src/ui/shell/theme.ts` and by the guide page
  through the same `prefs` module. A token that must differ is restated in the light
  block; everything else is theme-neutral.

## Finding where a thing sits

`web/styles.css` is one file, grouped by area with a comment banner (`── HEADER ──`,
`── PROJECTS ──`, …). Read the group, not the whole file. A value written in a rule as
a hex or an `rgba()` rather than a token is a candidate to move onto the palette — the
older "glass" system (`--surface`, `--glass*`) is still being carried across a piece at
a time.

## Proving a style change

Drawn, so a build says nothing. Prove it the **Verification** skill's way: on the
running app, in **both themes**, at a desktop and a phone width, asking the browser
what it **computed** — a `getComputedStyle` reading of a control's surface, border, ink
and radius, which is what the end-to-end checks assert (`e2e/checks/smoke.spec.ts`,
`e2e/checks/projects.spec.ts`). When a style should not come back, pin it with such an
assertion rather than trusting the eye.
