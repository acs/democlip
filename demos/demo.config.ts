/**
 * DemoClip's own demos, driven by the Graditone demo harness.
 *
 * The harness lives in the Graditone repo; run it from there with
 *   DEMO_CONFIG=~/devel/democlip/demos/demo.config.ts node src/run.ts <id>
 * Every path here is relative to this file.
 */
export default {
  app: {
    url: 'http://127.0.0.1:5173',
    command: ['npm', 'run', 'dev'],
    cwd: '..',
  },
  flowsDir: 'flows',
  outDir: 'out',
  postprocess: 'democlip',
  branding: {
    logo: 'democlip',
  },
};
