# The visual style

How DemoClip's interface is styled: the CSS-variable tokens, what a **control** is,
which shape a control takes, how identity colour is used, and the two themes. The
single source of these values is `web/styles.css`, in the `:root` block (dark, the
default) and the `[data-theme="light"]` overrides; this page is the map of it. The
**mark and the name** are the [Branding](../.agents/skills/branding/SKILL.md) skill's
subject, not this one.

## What a control is

A **control** — a button — is an **opaque surface of the scene colour**, never white:
`--control` is literally `var(--bg)`, so a button reads as part of the app rather than
a lit panel floating over it. Three things set it apart from the background: a hover
step, a hairline border, and a label colour; a soft shadow lifts the ones that float
over the picture.

| token | what it is |
|---|---|
| `--control` | the control's surface — `var(--bg)`, the scene colour |
| `--control-hover` | the surface under the pointer |
| `--control-line` | the control's hairline border |
| `--control-text` | the control's label |
| `--control-shadow` | the lift under a control that floats over the picture |

Every button in the app wears these — the header's theme/help controls, the source
toggles, Import, New and Export, the timeline's transport, the dialog buttons. A
button with a colour of its own is the exception the rule forbids (Export wore a blue
until it was removed).

## One shape: the rounded rectangle

Every control wears the same shape — the app's **rounded rectangle** — however it is
used. Two tokens carry it, both theme-neutral in `:root`:

- `--radius` (`9px`) — the ordinary control: the header's icon buttons, the sources,
  Import / New / Export, the clip-properties and annotate controls, the transport, the
  dialog buttons and the menus.
- `--radius-sm` (`5px`) — a key under about 22px (the timeline's cut/undo, the keys on
  a picked annotation), where the ordinary radius would round it back into a circle.

So the header reads as one row of the same control: the theme and help buttons, and the
project and profile buttons, are the same rectangle. A capsule (`border-radius:100px`)
is not in the set.

**Two shapes the rule excepts, both deliberate:**

- the **record button** keeps its **circle** — the red disc with its pulsing rings is
  the brand, and the one control whose shape says what it is;
- a **colour swatch** stays a **dot**, because it shows a colour.

## Colour

| token | role | dark | light |
|---|---|---|---|
| `--brand-red` | the brand's `Clip`, and the app's clip accent — the record button's red | `#E53E3E` (`--crimson`) | `#C62828` |
| `--crimson` | the record button and the recording accent | `#E53E3E` | `#E53E3E` |
| `--blue` | a link and the publish action | `#3B7FFF` | `#3B7FFF` |
| `--green` | a good state | `#22C55E` | `#22C55E` |
| `--amber` | a warning (a newer build is out) | `#F59E0B` | `#F59E0B` |

`--brand-red` follows `--crimson`, so the wordmark's accent and the record button
cannot drift; the light theme **deepens** it because `#E53E3E` sits at about 3.6:1
against `#ECF0FA`, under the 4.5:1 an 11px link wants.

**The five tones are identity, not decoration.** They name the profiles and projects
(`--tone-0`…`--tone-4`), and they are worn two ways:

- a row's **avatar badge** is a **fill** of the tone;
- the toolbar **pill** carries the tone as **ink and border** on the control surface —
  never as a fill.

The light theme restates the five deeper, because a tone that reads as ink on the dark
surface does not read on the light one.

| tone | dark (ink) | light (ink) |
|---|---|---|
| `--tone-0` | `#FF6B6B` | `#C62828` |
| `--tone-1` | `#A78BFA` | `#6D28D9` |
| `--tone-2` | `#60A5FA` | `#1D4ED8` |
| `--tone-3` | `#4ADE80` | `#166534` |
| `--tone-4` | `#FBBF24` | `#92400E` |

## Text and surfaces

| token | what it is | dark | light |
|---|---|---|---|
| `--text` | primary text | `#E4E6F0` | `#08091A` |
| `--text-mid` | secondary text, a meta line | `#8A90AA` | `#454B6A` |
| `--text-dim` | the dimmest text (the build's version) | `#484E6A` | `#9298B8` |
| `--bg` | the scene | `#060710` | `#ECF0FA` |
| `--surface` | a panel | `rgba(7,8,18,.92)` | `rgba(248,250,255,.95)` |
| `--surface-2` | a panel within a panel | `rgba(8,9,20,.82)` | `rgba(243,246,255,.9)` |
| `--glass`, `--glass-b`, `--glass-b2` | the older translucent fills and lines | white/black washes | white/black washes |
| `--idle-bg`, `--idle-bd` | the empty preview's wash and line | `rgba(6,7,16,.93)` | `rgba(236,240,250,.94)` |

`--surface` and the `--glass*` family are the **older system** — the "glass" panels
and fields — and are being moved onto the control palette a piece at a time. A new
panel or field should prefer the palette; a change that touches an existing glass one
may carry it across.

## Type

Two faces, both loaded from Google Fonts:

- `--font-ui` — **Syne** — titles and the interface's own prose.
- `--font-mono` — **JetBrains Mono** — the small **uppercase** labels, counts, times
  and other machine text, usually with `letter-spacing`.

Small control labels are uppercase with a little tracking (`letter-spacing:.06em` or
more); a heading is Syne at a weight, in `--text`.

## The two themes

**Dark is the default** (`:root`); **light** is the `[data-theme="light"]` override
block. The person's choice is kept in `prefs` and applied by
`src/ui/shell/theme.ts` on `<html>`; the guide page (`web/help.html`) wears the same
theme through the same `prefs` module, so the two cannot disagree. A token that must
differ between themes is defined once and restated in the light block; everything else
is theme-neutral.

## Proving a style change

A build says nothing about how the app looks. A style change is proved the way the
[Verification](../.agents/skills/verification/SKILL.md) skill says anything **drawn**
is: on the running app, in **both themes**, at a desktop and a phone width, and by
**asking the browser what it computed** — a `getComputedStyle` reading of the token a
control resolved to (its surface, border, ink, radius), which is what the end-to-end
checks assert. A circle that should be a rectangle, a control that kept a blue of its
own, or a tone used as a fill instead of ink are all caught that way.
