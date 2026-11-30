// What card this clip wears at the head of its timeline, and what it shows.
//
// The rule is the clip's own: it says **add to video** as one of its properties, and when that
// is on the clip's timeline opens with the clip's words over its first frame for two seconds,
// with the day and the app's name under them. The switch is the whole of it — a **logo** does
// not ask for a card on its own, and neither does a title: nothing the clip says about itself
// reaches the video until the switch says so, which is what a profile that fixes a logo and the
// switch together relies on. The card is a real head of the timeline, so the review shows it and
// every export writes it; nothing is added only at export time. Nothing here draws —
// `card-render` is the one drawing — and publishing never asks: a post uses the words alone.

import type { Clip } from '../../domain/clip/Clip.js';
import { IntroCard } from '../../domain/clip/IntroCard.js';
import { clipProperty } from '../clip/clip-properties.js';

/** How long the card the export may put at its head lasts, in seconds. */
export const INTRO_S = 2;

/**
 * The card this clip asks its export to put at its head, or null when it asks for none — the
 * **add to video** switch off. `when` is the day the card is made, which its last line says;
 * `clip` is the clip the export is of.
 */
export function introFor(clip: Clip, when: Date = new Date()): IntroCard | null {
  if (clipProperty('addToExport')?.value(clip.properties) !== 'true') return null;
  return IntroCard.of(clip.properties.get('title'), clip.properties.get('description'), when, INTRO_S, clip.properties.get('logo'));
}
