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
- **`demo-clip-workflow`** — imports the caption-free recording
  `out/demo-clip-tour.webm`, scrubs to a moment with something in it (the clip
  opens on the studio's idle frame otherwise) and shows the properties/branding,
  an arrow annotation, a cut and the YouTube dialog. It takes the tour's muxed recording,
  not its finished `out/demo-clip-tour.mp4`: the export has the captions drawn
  into the picture, and the workflow needs a clean clip to finish. Run the tour
  first: the workflow imports its file.
