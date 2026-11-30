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
