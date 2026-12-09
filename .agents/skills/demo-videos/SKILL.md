---
name: Demo video
description: Use when creating, running or reviewing a DemoClip demo video — the flowclip flows under demos/. Covers the short authoring loop (walk → record → finish), the flow DSL, finding the app's hooks, the controls a flow cannot press, and how to verify a capture. Triggers on: demo video, demos/, flows/*.yaml, demo-clip, flowclip, demo:walk, demo:finish, record a demo, add a demo.
---

# DemoClip demo videos

A demo video is a **flow** — `demos/flows/<category>/<id>.<lang>.yaml` — run by the
published **`@democlip/flowclip`**. The flow is the deliverable; the video is a build
artifact in `demos/out/` (git-ignored). Two documents own the facts this skill assumes:

- **`demos/README.md`** — the commands and the demos themselves (the source of truth for
  running).
- **flowclip's README** (`@democlip/flowclip`) — the flow DSL and every switch.

This skill is the runbook and the traps.

## The short loop

A demo is **recorded in real time** — the flow's own `hold`s are the footage — so a full run
costs about as long as the clip, and the recording is the floor. The loop is built so the
recording is paid for only when the *steps* move:

```bash
cd demos
npm run demo:walk <id>    # drive every step against the app, record nothing       ~5 s
npm run demo:record <id>  # record + mux + write the plan; no DemoClip step       ~22 s
npm run demo:finish <id>  # ONLY the DemoClip step, from out/ — no recording      ~5–8 s
npm run demo <id>         # the whole thing (record + finish)                     ~30 s
```

- **Write** the flow against `demo:walk`: a moved selector or a bad order fails in seconds
  with nothing recorded.
- **Record** once the steps are right.
- **Finish** for every wording or branding change — a caption, the title, the description,
  the logo does not move a step, so `--finish` re-applies the plan an earlier run left in
  `out/` (`<id>.democlip-plan.json`) to the recording already on disk. That is what it is for.

`npm run demo:all` is `--all`, which is **English-only** and re-records every demo; add
`--lang all` for the Spanish variants too. In a scripted run add `DEMO_NO_OPEN=1` (or
`DEMOCLIP_HEADLESS=1`) so no DemoClip window is left behind.

## The flow DSL, in one screen

`click` · `clickAt` · `drag` · `fill` · `select` · `setInputFiles` · `waitFor` ·
`waitForFunction` · `press` · `evaluate` · `goto`, plus `caption` (→ a DemoClip text
annotation) and `hold` (ms pause after the step).

- `clickAt` presses `to: {x,y}` — fractions of the **element's** box — which is how a point
  on a canvas or a timeline strip is pressed. `drag` runs `from` → `to`, the same fractions:
  it is how a magnifier is placed (press the detail, drag outward).
- `fill` takes `text`, `select` takes `value`, `setInputFiles` takes a `file` **relative to
  `demo.config.ts`**.
- `goto` with no url **reloads** the app — how a demo shows a later sitting.
- A `caption` is **not** drawn into the recording: it becomes a DemoClip text annotation.
- A `democlip` block may brand the clip (`logo`, `titleCard`, `annotationColour`) and declare
  annotations; `actionCues: true` marks every action with an arrow and a `thud`.

**Keep a caption under ~57 characters.** It is rendered as a single line at a fixed height,
so a longer one runs off the right edge of the picture (72 characters did). Split it across
two steps rather than clipping it.

## Finding the app's hooks

Do **not** guess a selector. The app's own end-to-end suite drives the real app, so
`e2e/checks/*.spec.ts` is the best source — copy its selectors *and* its sequences (the
annotations spec's `section()` bounds a section by two presses on `#thumbs`).

Then, in order: a stable **id** (`#file-input`, `#capture-close`, `#btn-new`, `#props-btn`,
`#play-btn`, `#thumbs`), a **`data-*` hook** (`.annotate-row[data-kind="…"]`,
`#prop-menu .prop-row[data-id="…"]`, `[data-act="cut"]`), a class, and last a positional one.

The hooks a flow actually needs:

| want | selector |
|---|---|
| import a recording | `#file-input` (with `setInputFiles`) |
| close the record sources over the preview | `#capture-close` |
| a kind on the annotate bar | `#annotate-bar .annotate-row[data-kind="arrow\|text\|image\|sound\|magnifier"]` |
| bound a **section** on the timeline | `clickAt` twice on `#thumbs`, `y: 0.5` |
| a pick's property panel | `#prop-menu.on`, then `#prop-menu .prop-row[data-id="…"]` |
| a sound's own panel | opens **by itself** when a sound is placed (`#prop-menu .prop-sound-select`, `.prop-sound-play`) |
| finish the session (`New`) | `#btn-new` |
| a projects menu / a new project | `#project-btn` → `#project-menu.on` → `#project-menu .profile-new-btn` |
| a project's overview (a person's own project is the row **with a bin**) | `#project-menu .project-row:has(.profile-ico[data-act="remove"]) .profile-ico[data-act="overview"]` |
| open a recording from the overview | `.proj-row .proj-btn:not(.proj-btn-danger)` |

**`fill` uses `.first()`** — it always fills the first match, so a dialog's *second* field is
addressed positionally: `#project-def-rows .pdef-row:nth-child(2) .pdef-input`.

## What a flow cannot press

The picked annotation's own controls — the ×, the copy and the **✎ settings** — are
**canvas-drawn**: there is no DOM element to name. The e2e reaches the settings by asking the
app's own layer where it drew the control (`e2e/helpers/annotations.ts`); a flow has no such
reach. So a flow **cannot open an arrow's, a text's, an image's or a magnifier's settings** —
a zoom, a colour or a duration is out of reach of a YAML step.

Two consequences:

- Show what a flow *can* do: the **placement** (the drag that makes a kind) and the **rim**
  (a grip dragged to resize), not the panel.
- A **sound** is the exception: a kind with no box on the picture has its preferences opened
  for it on commit, and they are then an ordinary `#prop-menu` — so a sound's name can be
  chosen (`select` on `.prop-sound-select`) and auditioned (`.prop-sound-play`).

## Sound: play, or be silent

The review only routes a clip's audio through Web Audio **while a clip is playing**, so a
flow that never presses `#play-btn` records **silence**. That is why the tour and the projects
demo are silent — a choice, not a fault, and one to state in the pull request. To give a demo
sound, play the clip (and step past a silent lead-in first); a sound annotation is heard during
that playback, and so is the panel's own ▶.

The capture needs a working **audio output device**: with none, Chromium freezes its Web Audio
clock and the clip comes out silent (the runner says so).

## The DemoClip finish

Post-processing imports the muxed recording into DemoClip, applies the **plan** — branding from
`demo.config.ts` unless the flow overrides it, plus the captions — and writes the MP4 and an
editable pair in `out/edit/`. It needs a DemoClip build (the newest found; `DEMOCLIP_APP` names
one). Without one the capture still succeeds and the finish is skipped with a note.

- `--handoff` stops at the recording and leaves the plan for the **MCP** to apply in a window a
  person can see.
- `--finish` re-applies a plan to a recording already on disk.
- The window is **headful by default and left open** after the export so the clip can be
  reviewed; `DEMO_NO_OPEN=1` / `DEMOCLIP_HEADLESS=1` turn that off.

## Verifying a capture

1. `demo:walk` — the steps drive the app, nothing is recorded.
2. Probe the file:
   ```bash
   ffprobe -v error -show_entries format=duration -show_entries stream=codec_type,codec_name,width,height,channels -of default=noprint_wrappers=1 demos/out/<id>.mp4
   ```
3. **Read frames** — the cheap way to see what the video actually shows:
   ```bash
   ffmpeg -v error -ss 15 -i demos/out/<id>.mp4 -frames:v 1 -vf scale=720:-1 /tmp/f.png
   ```
4. Confirm the sound is real, not silent:
   ```bash
   ffmpeg -hide_banner -i demos/out/<id>.mp4 -af volumedetect -f null /dev/null 2>&1 | grep -E 'mean_volume|max_volume'
   ```
   A silent-by-design demo shows no reading at all — expected, not a fault.

## Traps

- **A magnifier over a *playing* stretch is blurred.** While playing it reads a coarser copy of
  the picture; parked it is crisp. Show a lens with the playhead **parked**, and play the clip
  first if the demo needs sound. (The review's playing render is its own change, recorded as a
  todo.)
- **`actionCues` / `cue: true` place the arrow by the *viewport*, not the picture** — a control
  outside the picture (the annotate bar) gets a misplaced arrow. Leave cues off.
- **The app does not preload the sample on a dev build** (only `?sample=1`), so a flow imports
  it itself.
- **The recording opens on the sample's blank first frame.** Step into it
  (`press Shift+ArrowRight`) so the clip reads as a clip; reopening a recording begins a
  session, so close `#capture-close` and step in again.
- **The title card's background is a frame DemoClip picks** from the clip, so it can show a
  late UI state rather than the app's start.
- **A demo-only change runs no e2e** — `demos/` is exempted from the suite in CI; it runs
  `quality` and `mcp` only.
- **`app.expect`** in `demo.config.ts` refuses a server that is not DemoClip (the wrong-scheme
  port trap). Without it, a run drives whatever answers on the port.

## Flow review checklist

- Reads as a tutorial: a caption per beat, no dead air, the final state held ~1.5–3 s.
- Every caption under ~57 characters, and the lesson the demo is *for* is visible, not a list
  of steps.
- Selectors from the app's own suite or a real hook — no guessed classes, no coordinates.
- Ran clean: `demo:walk` green, no page errors, and read frames confirm the change.
- The finished MP4 has the right length, picture and sound — or is silent **on purpose**, and
  says so.
- `demos/README.md` still matches the DSL if you added an action or an attribute.
- The flow is committed; `demos/out/` never is.
