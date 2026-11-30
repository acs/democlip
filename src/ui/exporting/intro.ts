// What cards this clip wears on its timeline, and what they show.
//
// The rule is the clip's own: it says **add to video** as one of its properties, and when that is
// on, the timeline opens with the clip's words over a frame of the recording for two seconds —
// the **title card** — and closes with its **logo**, its **URL** and the day line over the same
// frame for the same two seconds — the **final card**. The switch is the whole of it: a **logo**
// does not ask for either on its own, and neither does a title. Both cards are real stretches of
// the timeline, so the review shows them and every export writes them; nothing is added only at
// export time. Nothing here draws — `card-render` is the one drawing — and publishing never asks:
// a post uses the words alone.

import type { Clip } from '../../domain/clip/Clip.js';
import { IntroCard } from '../../domain/clip/IntroCard.js';
import { clipProperty } from '../clip/clip-properties.js';

/** How long the **title card** at the head of a clip lasts, in seconds. */
export const INTRO_S = 2;

/** How long the **final card** at the end of a clip lasts, in seconds. */
export const OUTRO_S = 2;

/** Whether the clip asks for its cards at all: the **add to video** switch. */
function asksForCards(clip: Clip): boolean {
  return clipProperty('addToExport')?.value(clip.properties) === 'true';
}

/**
 * The **title card** this clip asks its timeline to open with, or null when it asks for none —
 * the **add to video** switch off. `when` is the day the card is made, which its last line says;
 * `clip` is the clip it is of.
 */
export function introFor(clip: Clip, when: Date = new Date()): IntroCard | null {
  if (!asksForCards(clip)) return null;
  return IntroCard.of(clip.properties.get('title'), clip.properties.get('description'), when, INTRO_S, clip.properties.get('logo'));
}

/**
 * The **final card** this clip asks its timeline to close with, or null when it asks for none —
 * the **add to video** switch off. It is the clip's **logo**, its **URL** as the card's headline,
 * and the day line, and nothing else the clip says about itself: the same frame as the title card
 * holds, at the same half strength. A clip with no URL shows the logo and the day line alone.
 */
export function outroFor(clip: Clip, when: Date = new Date()): IntroCard | null {
  if (!asksForCards(clip)) return null;
  return IntroCard.of(clip.properties.get('url'), '', when, OUTRO_S, clip.properties.get('logo'));
}
