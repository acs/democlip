/**
 * DemoClip's own demos, driven by flowclip (the published `@democlip/flowclip`).
 *
 * Run them from this directory with `npm run demo <id>` (see README.md); flowclip
 * resolves every path here relative to this file.
 */
export default {
  app: {
    url: 'http://127.0.0.1:5173',
    // flowclip starts the app here when nothing answers. `npm run dev` serves
    // HTTPS now (a self-signed certificate the recording browser does not trust),
    // and `dev:http` is the app's own loopback-http server.
    command: ['npm', 'run', 'dev:http'],
    cwd: '..',
    // Tell the app apart from any other server on the port: flowclip refuses a
    // page that is not DemoClip rather than driving it and failing on a selector.
    expect: { title: 'DemoClip' },
  },
  flowsDir: 'flows',
  outDir: 'out',
  postprocess: 'democlip',
  branding: {
    logo: 'democlip',
  },
};
