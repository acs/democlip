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
    // The harness drives a plain-http loopback dev server: `npm run dev` serves
    // HTTPS now (a self-signed certificate the recording browser does not trust),
    // and `dev:http` is the app's own loopback-http server.
    command: ['npm', 'run', 'dev:http'],
    cwd: '..',
  },
  flowsDir: 'flows',
  outDir: 'out',
  postprocess: 'democlip',
  branding: {
    logo: 'democlip',
  },
};
