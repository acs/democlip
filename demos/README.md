# DemoClip demos

DemoClip's own demo videos. They are driven by **[flowclip](https://github.com/acs/flowclip)**
(`@democlip/flowclip`): Playwright drives the app through a described flow and records video
and real audio, and DemoClip itself imports, brands and exports the clip. A flow is data — the
same YAML that produces the video also *is* the description of the flow.

## Run it

```bash
cd demos
npm install                      # flowclip, and nothing else to install by hand

npm run demo demo-clip-workflow  # one demo (English is the default)
npm run demo demo-clip-tour
npm run demo demo-clip-magnifier
npm run demo:all                 # every demo
npm run demo:list                # the catalog
npm run demo:check               # tools, the app and its audio — check before a run
```

A demo is **recorded in real time** — the flow's own `hold`s are the footage — so a full
run costs about as long as the clip. While a flow is being written, the cheap halves keep
the loop short:

```bash
npm run demo:walk <id>           # drive every step against the app, record nothing (~5 s)
npm run demo:record <id>         # record and mux, but skip the DemoClip finish
npm run demo:fast <id>           # finish too, smallest: no editable pair, no DemoClip window
npm run demo:finish <id>         # re-finish a capture whose steps have not moved; record nothing (~5 s)
```

Once a flow's **steps** are right, a change that does not move one — a caption's words, the
title, the description, the logo — needs no new recording: `demo:finish` re-runs only the
DemoClip step, against the recording and the plan the previous run left in `out/`.

flowclip needs **ffmpeg** on `PATH`, a **working audio output device** (Chromium's Web Audio
clock drives the recording — without one the clip is silent), and a **DemoClip build** for the
finishing step. It takes the newest one it can find (a local `~/devel/democlip/dist`, or the
build in an npx-cached `democlip-mcp`); name one outright with `DEMOCLIP_APP=/path/to/dist`.

`demo.config.ts` names the app: it starts DemoClip's own loopback-http dev server
(`npm run dev:http`) on `127.0.0.1:5173` when nothing answers, refuses a page that is not
DemoClip (`app.expect`), and has flowclip brand each clip with the DemoClip logo. Every path in
it is relative to that file.

Outputs land in `demos/out/` (ignored — never committed): the muxed `<id>.webm`, the finished
`<id>.mp4` from DemoClip, and the editable pair in `out/edit/` (the same clip, caption-free,
with a `.democlip.json` sidecar holding its annotations). The flow YAML is the artifact to
commit — `out/` never is; re-run the flow to rebuild the video.

## The demos

- **`demo-clip-workflow`** — **the main demo video**, and the clip shown on the project's
  front page. It imports the caption-free Graditone recording
  `../web/public/samples/play-a-score-raw.mp4`, closes the record sources the session opens
  with, points an arrow at the score, cuts the clip's silent lead-in, plays it, and shows the
  properties/branding and the YouTube dialog. It finishes a real Graditone clip, so the demo
  shows what DemoClip is for: finishing someone else's recording. **Playing the clip is what
  gives the demo its sound** — a flow that never presses play records silence.
- **`demo-clip-tour`** — the studio, the light/dark switch, the quick reference, the projects
  and the profiles. **Silent by design**: it never plays a clip, and the review only routes a
  clip's audio through Web Audio while a clip is playing.
- **`demo-clip-magnifier`** — the **magnifier** annotation: pick it, drag from a detail outward
  for a round lens that enlarges the detail and dims the rest, then drag its rim to widen it.
  It plays the recording first (that is what gives it sound), then places the lens while the
  playhead is parked — a lens over a *playing* stretch reads a coarser copy of the picture in
  the review, so a parked lens is the crisp way to show what the tool does.
- **`demo-clip-sound`** — the **sound** annotation: bound a section on the timeline, add one of
  the app's own sounds over it, choose which from the drop-down, and play it back mixed with the
  recording. A sound is heard and never drawn, so nothing appears over the picture — and the
  demo's own sound is that sound landing over the music.
- **`demo-clip-projects`** — **projects**: make one (a name and what it is for), import a
  recording into it, finish the session, then reload the page and **recover the clip** from the
  project's overview. It shows a clip outliving the sitting, and is silent like the tour — it
  never plays.

The recording lives **with the app** (`web/public/samples/play-a-score-raw.mp4`), served beside
it, so one copy both travels with a fresh clone and is the sample DemoClip preloads into the
Default project. It is Graditone's `play-a-score` capture re-encoded to a small H.264/AAC file
— the raw, caption-free one, not Graditone's finished `play-a-score.mp4`, whose captions and
branding are already drawn into the picture.

## Writing a flow

A flow lives at `flows/<category>/<id>.<lang>.yaml` — the studio flows under `flows/tour/`, the
magnifier and the sound demo under `flows/annotate/`, and the projects demo under
`flows/projects/` — each in English (`<id>.en.yaml`).
Steps are `click`, `clickAt`,
`drag`, `fill`, `select`, `setInputFiles`, `waitFor`, `waitForFunction`, `press`, `evaluate`,
`goto`, plus `caption`/`hold` modifiers.

A `caption` is **not** drawn into the recording: each becomes a DemoClip **text annotation**
over its step's stretch, so it can be moved, reworded or restyled in DemoClip afterwards — the
capture itself stays annotation-free, and only the exported clip carries them. A flow's
`democlip` block may also brand the clip and add annotations, and `actionCues: true` marks every
action with an arrow and a sound. The full reference is flowclip's own README.

To keep the runner current, bump the `@democlip/flowclip` version in `package.json` — the
package is where the engine lives, and this project is one of its clients.
