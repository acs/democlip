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
  `fixtures/play-a-score-raw.mp4`, scrubs onto the score (the clip opens on
  Graditone's home screen otherwise) and shows the properties/branding, an arrow
  annotation, a cut and the YouTube dialog. It finishes a real Graditone clip so
  the demo shows what DemoClip is for: finishing someone else's recording. The
  fixture is Graditone's `play-a-score` capture, re-encoded to a small H.264/AAC
  file — the raw, caption-free one, not Graditone's finished `play-a-score.mp4`,
  whose captions and branding are already drawn into the picture. It travels with
  the flow, so a fresh clone can re-record the demo without running Graditone.
