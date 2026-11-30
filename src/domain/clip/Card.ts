// A card the clip wears on its timeline: a frame of the recording held still, with what the clip
// wears drawn over it — and, over both, how long the card lasts.
//
// There are two of them: the **title card** at the head of the timeline and the **final card** at
// its end. Both are this one value: a **background** (the frame it holds and the strength it is laid
// at), the **annotations** drawn over it (the clip's **logo** as an image annotation, its words as
// text annotations), and its **duration**. The old value held only the words, the day line and the
// logo's name; everything else about a card — the background's strength, the mark — was decided in
// the renderer. Here it is all one thing.
//
// It is a **value**: it is built once, from the clip, and never changes. It is pure — it measures
// nothing and touches no canvas — so where an annotation's geometry needs a browser fact (a text's
// measured width, a mark's own proportions), the view supplies it, exactly as the text kind already
// takes a measured width. The clip's own branding (`ui/exporting/intro.ts`) is what builds one; the
// one renderer (`ui/exporting/card-render.ts`) is what draws it.

import type { Annotation } from '../annotation/Annotation.js';
import { opacityOf } from '../annotation/AnnotationOpacity.js';

/**
 * How strongly the frame behind a card is laid down: **half strength**, so the branding reads over
 * it. The frame itself is a moment of the recording, chosen by the card's background.
 */
export const CARD_BG_OPACITY = 0.5;

/** The frame a card holds, and the strength it is laid at. */
export interface CardBackground {
  /** The moment of the recording the card holds, in seconds. */
  readonly at: number;
  /** How strongly that frame is laid over black: 0 < `opacity` ≤ 1, fully opaque by default. */
  readonly opacity: number;
}

export class Card {
  private constructor(
    /** The frame the card holds and the strength it is laid at. */
    readonly background: CardBackground,
    /** What is drawn over the background: the mark and the words, in draw order. */
    readonly annotations: readonly Annotation[],
    /** How long the card lasts, in seconds. */
    readonly seconds: number,
  ) {}

  /**
   * The card a background, its annotations and a length make, or null when there is no time to
   * show it in. The background's moment is pulled to 0 or later and its opacity is clamped, so a
   * card from a stored clip or a hand is never out of bounds.
   */
  static of(background: CardBackground, annotations: readonly Annotation[], seconds: number): Card | null {
    if (!(seconds > 0)) return null;
    return new Card(
      { at: Math.max(0, background.at), opacity: opacityOf(background.opacity, CARD_BG_OPACITY) },
      annotations,
      seconds,
    );
  }
}
