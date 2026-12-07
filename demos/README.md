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
  `../web/public/samples/play-a-score-raw.mp4`, closes the record sources the
  session opens with, points an arrow at the score, cuts
  the clip's silent lead-in, plays it, and shows the properties/branding and the
  YouTube dialog. It finishes a real Graditone clip so the demo shows what
  DemoClip is for: finishing someone else's recording. The file is Graditone's
  `play-a-score` capture, re-encoded to a small H.264/AAC file — the raw,
  caption-free one, not Graditone's finished `play-a-score.mp4`, whose captions
  and branding are already drawn into the picture. It lives **with the app**
  (`web/public/samples/`), served beside it, so one copy both travels with a fresh
  clone and is the sample DemoClip preloads into the Default project (README →
  Features → *A sample to start from*).
- Playing the clip is what gives the demo its **sound**. The review only routes a
  clip's audio through Web Audio — the same graph the demo harness records — while
  it is playing a boosted clip, so a flow that never presses play records silence.
  That is why the workflow cuts the lead-in and then plays: the music lands in the
  demo.
