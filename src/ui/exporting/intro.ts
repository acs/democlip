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
//
// This is where a card is **built**, because a card's annotations need facts only the view has:
// the picture's size, to measure the words and place the mark. The mark is an **image annotation**
// whose picture is the app's own logo in the picture store, built from the logo's own proportions
// (`ui/logos.ts`) so it needs no decode; the words are **text annotations** (`intro-text.ts`). Both
// go into the one `Card` value (`domain/clip/Card.ts`) with the background and the duration, and
// the one renderer draws it.

import type { Clip } from '../../domain/clip/Clip.js';
import { Card, CARD_BG_OPACITY } from '../../domain/clip/Card.js';
import { Span } from '../../domain/clip/Span.js';
import { ImageAnnotation } from '../../domain/annotation/ImageAnnotation.js';
import type { Annotation } from '../../domain/annotation/Annotation.js';
import { logoPictureId, logoSize } from '../logos.js';
import { clipProperty } from '../clip/clip-properties.js';
import { measureTextWidth } from '../annotating/text-measure.js';
import { introText, type Measure } from './intro-text.js';
import { LOGO_SPACE, logoRect } from './logo-rect.js';

/** How long the **title card** at the head of a clip lasts, in seconds. */
export const INTRO_S = 2;

/** How long the **final card** at the end of a clip lasts, in seconds. */
export const OUTRO_S = 2;

/** The id the card's mark is made with, so it is one known annotation and not a stray. */
const CARD_MARK_ID = 'card-mark';

/** Whether the clip asks for its cards at all: the **add to video** switch. */
function asksForCards(clip: Clip): boolean {
  return clipProperty('addToExport')?.value(clip.properties) === 'true';
}

/**
 * The moment of the recording a card holds: the **middle** of the kept recording — once the
 * recording has settled, past any opening transition — rather than its first frame. The same
 * moment for both cards, and the same the export's still is fetched from, so the review and the
 * file show the same backdrop.
 */
function backgroundOf(clip: Clip): number {
  const kept = clip.keptLength();
  if (!(kept > 0)) return 0;
  return clip.timeline().sourceOf(kept / 2);
}

/**
 * The **title card** this clip asks its timeline to open with, or null when it asks for none —
 * the **add to video** switch off, or a clip with no picture to draw it over. `when` is the day
 * the card is made, which its last line says.
 */
export function introFor(clip: Clip, when: Date = new Date(), measure: Measure = measureTextWidth): Card | null {
  return cardFor(clip, clip.properties.get('title'), clip.properties.get('description'), INTRO_S, when, measure);
}

/**
 * The **final card** this clip asks its timeline to close with, or null when it asks for none. It
 * is the clip's **logo**, its **URL** as the card's headline, and the day line, and nothing else
 * the clip says about itself: the same frame as the title card holds, at the same strength. A clip
 * with no URL shows the logo and the day line alone.
 */
export function outroFor(clip: Clip, when: Date = new Date(), measure: Measure = measureTextWidth): Card | null {
  return cardFor(clip, clip.properties.get('url'), '', OUTRO_S, when, measure);
}

/** A card from the clip's words, its logo and the day it is made, or null when there is none. */
function cardFor(clip: Clip, title: string, description: string, seconds: number, when: Date, measure: Measure): Card | null {
  if (!asksForCards(clip)) return null;
  const size = clip.size();
  if (!size) return null;                       // a card is drawn over a picture, so none without one
  const picture = { w: size.width, h: size.height };
  const mark = markFor(clip.properties.get('logo'), picture);
  return Card.of(
    { at: backgroundOf(clip), opacity: CARD_BG_OPACITY },
    cardAnnotations(mark, title, description, stampOf(when), picture, measure),
    seconds,
  );
}

/** The card's content: the mark first, then the words, in the room the mark leaves. */
function cardAnnotations(
  mark: ImageAnnotation | null,
  title: string,
  description: string,
  stamp: string,
  picture: { w: number; h: number },
  measure: Measure,
): readonly Annotation[] {
  const words = introText(title, description, stamp, picture, mark ? LOGO_SPACE : 0, measure);
  return mark ? [mark, ...words] : words;
}

/**
 * The clip's logo as an **image annotation** over the card — scaled to its own proportions and
 * never stretched, centred in the logo row — or null when the clip wears no logo, or one this
 * build does not serve. Its picture is the app's own file in the picture store, so the image kind
 * draws it rather than a kind fitted to it.
 */
function markFor(name: string, picture: { w: number; h: number }): ImageAnnotation | null {
  const logo = name.trim();
  const size = logoSize(logo);
  if (!size) return null;
  const rect = logoRect(picture, size);
  return ImageAnnotation.create(Span.of(0, 1), {
    imageId: logoPictureId(logo),
    x: rect.x / picture.w,
    y: rect.y / picture.h,
    width: rect.width / picture.w,
    height: rect.height / picture.h,
    imageAspect: size.width / size.height,
    pictureAspect: picture.w / picture.h,
  }, CARD_MARK_ID);
}

/** The line a card wears under its words: the day it was made, and the app's name. */
export function stampOf(when: Date): string {
  return `${dayOf(when)} - DemoClip`;
}

/** The day, in the person's own time, as `YYYY-MM-DD`. */
function dayOf(when: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}
