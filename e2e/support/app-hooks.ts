// The one module the suite imports into the page.
//
// Vite serves this module and rewrites its imports to the same URLs the app
// loaded, so the suite and the app share one instance of each module. Importing
// `/src/session.js` from the page directly would create a *second* instance — the
// app loads `/src/session.ts` — and the app's views would never see the seeded clip.
//
// Everything a check reaches into the app through goes here, so the URLs are
// resolved in one place.

export { session } from '../../src/session.js';
export { player, cardSecondsNow, outroSecondsNow } from '../../src/ui/clip/clip.js';
export { playback } from '../../src/ui/clip/playback.js';
export { strip } from '../../src/ui/clip/timeline-ui.js';
export { setPhase, currentPhase } from '../../src/state.js';
export { openReview } from '../../src/ui/clip/review-flow.js';
export { capture } from '../../src/infra/capture.js';
// The loudness rule, so a check can measure an exported file with the app's own numbers.
export { measure } from '../../src/domain/sound/Loudness.js';
// The picked annotation's own settings control, so a check can press it wherever the
// layer draws it...
export { canvas } from '../../src/ui/annotating/annotation-canvas.js';
export { selection } from '../../src/ui/cutting/selection.js';
// The card's own words, so a check can read the lines the card is drawn with...
export { introText } from '../../src/ui/exporting/intro-text.js';
export { settingsControl } from '../../src/ui/annotating/annotation-layer.js';
