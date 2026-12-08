// The surface's session operation: start over — the app's own **New**.
//
// It is the New flow, so the recording the session became stays finished in its project,
// the clip in front of the person is cleared and a fresh draft begins. That is what a
// hand-off needs: a clean clip to bring a take into, rather than one left open that the
// take would append to.
//
// The button's own reading of a busy app is said plainly here rather than half-done. New
// while a take is in flight **stops the take** and starts over on the next press, and
// while the clip is being written it is put away — so an agent is refused with the reason,
// one step at a time, instead of being told it started over when it did not.

import type { Result } from './surface.js';

/** What the surface needs of the app's New flow. */
export interface NewSession {
  /** The app's own New: end the session and begin a fresh draft. It decides nothing about the clip. */
  readonly start: () => Promise<void>;
}

export interface Starter {
  newClip(): Promise<Result>;
}

/** Why a fresh session cannot begin now — the app's own reason, in words — or null when it can. */
function busy(phase: string): string | null {
  switch (phase) {
    case 'recording':
      return 'a take is in flight — stop it first, then start a new clip';
    case 'starting':
      return 'the browser is asking what to share — answer it, then start a new clip';
    case 'encoding':
      return 'the clip is being written — wait for the export to finish';
    default:
      return null;
  }
}

export function createStarter(newSession: NewSession, phase: () => string): Starter {
  return {
    async newClip() {
      const notNow = busy(phase());
      if (notNow) return { ok: false, reason: notNow };
      await newSession.start();
      return { ok: true };
    },
  };
}
