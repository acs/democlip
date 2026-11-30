// The sample clip the app preloads into the Default project.
//
// A fresh DemoClip opens with the Graditone `play-a-score` recording already in the
// Default project — the file the app itself serves (`web/public/samples/`), so the person
// has a clip to reproduce the demo video from without importing one first.
//
// This module is the **rule**, free of the DOM so it can be read in node: whether a page
// was asked to seed (`?sample=1`, the same shape as the agent's `?agent=1`) and whether the
// seed should run at all. The browser half — fetching the file and importing it — is
// `sample-seed.ts`.

/** The id the sample recording is written under, so opening the page twice is one copy. */
export const SAMPLE_RECORDING_ID = 'sample-play-a-score-raw';

/** Where the app serves the sample: beside it, so it follows the base it is served on. */
export const SAMPLE_FILE = './samples/play-a-score-raw.mp4';

/** The name the file is imported as — its own, so the take reads as the recording it is. */
export const SAMPLE_FILE_NAME = 'play-a-score-raw.mp4';

/** Whether the page asked for the sample to be preloaded: `?sample=1`, and nothing else. */
export function sampleAskedFor(search: string): boolean {
  return new URLSearchParams(search).get('sample') === '1';
}

export interface SeedFacts {
  /** Is this a production build? The deployed app preloads the sample; the dev server does not. */
  readonly production: boolean;
  /** Did the page ask for it (`?sample=1`)? */
  readonly requested: boolean;
  /**
   * Is the page being driven by an agent (`?agent=1`)? The sample is for a person arriving;
   * a driven page opens on a clean clip, so an agent and the MCP's own checks are never
   * handed a take they did not make.
   */
  readonly driven: boolean;
  /** Is this a fresh install — no written project book and no recordings at all? */
  readonly freshInstall: boolean;
  /**
   * Is a session in progress — an open recording that already holds a take? An empty draft
   * is not: the app opens one on every load, and it is not work to interrupt.
   */
  readonly sessionInProgress: boolean;
  /** Is the sample already in the store, under its fixed id? */
  readonly samplePresent: boolean;
}

/**
 * Whether to preload the sample now.
 *
 * A page an agent drives is never seeded, and the sample is never a second copy and never
 * interrupts a session: a recording already under its id, or an open recording that holds a
 * take, stops it. A page that asked for it gets it anywhere — the dev server and a harness
 * included — and a production build gets it on a fresh install, so a deployed DemoClip opens
 * with the clip. Everything else leaves the app as it was.
 */
export function shouldSeedSample(facts: SeedFacts): boolean {
  if (facts.driven || facts.samplePresent || facts.sessionInProgress) return false;
  if (facts.requested) return true;
  return facts.production && facts.freshInstall;
}
