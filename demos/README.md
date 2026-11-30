# DemoClip demos

These are DemoClip's own demo flows. They are driven by the project-agnostic
demo harness in the Graditone repository — Playwright records the app, and
DemoClip itself imports, brands and exports the clip.

Run from the Graditone checkout:

```bash
cd <graditone>/demos
DEMO_CONFIG=~/devel/democlip/demos/demo.config.ts node src/run.ts demo-clip-tour
```

`demo.config.ts` starts DemoClip's dev server on `127.0.0.1:5173` when nothing
answers, sets `postprocess: democlip` and brands the clip with the DemoClip
logo. Outputs land in `demos/out/` (ignored).

Two flows:

- **`demo-clip-tour`** — the studio, the light/dark switch, the quick reference,
  the projects and the profiles.
- **`demo-clip-workflow`** — imports the caption-free Graditone recording
  `fixtures/play-a-score-raw.mp4`, points an arrow at the score, cuts the clip's
  silent lead-in, plays it, and shows the properties/branding and the YouTube
  dialog. It finishes a real Graditone clip so the demo shows what DemoClip is
  for: finishing someone else's recording. The fixture is Graditone's
  `play-a-score` capture, re-encoded to a small H.264/AAC file — the raw,
  caption-free one, not Graditone's finished `play-a-score.mp4`, whose captions
  and branding are already drawn into the picture. It travels with the flow, so a
  fresh clone can re-record the demo without running Graditone.
- Playing the clip is what gives the demo its **sound**. The review only routes a
  clip's audio through Web Audio — the same graph the demo harness records — while
  it is playing a boosted clip, so a flow that never presses play records silence.
  That is why the workflow cuts the lead-in and then plays: the music lands in the
  demo. A cut rebuilds the timeline's thumbnail strip, which seeks the element
  through the clip and leaves it at the end, so the flow brings the playhead back
  to the start before playing.
