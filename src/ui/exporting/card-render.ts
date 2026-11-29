// The title card, drawn the one way: the clip's logo above its words, over whatever frame
// the card holds.
//
// The export renderer and the review both draw through here, so the card a person watches at
// the head of the timeline and the card written into the file are made by the same code and
// cannot drift. The frame under it — the clip's first kept frame, held still — is drawn by
// the caller, because the export draws it from the decoder and the review from the element.

import type { Annotation } from '../../domain/annotation/Annotation.js';
import { CARD_BG_ALPHA } from '../../domain/clip/IntroCard.js';
import { drawAnnotations } from '../annotating/annotation-layer.js';
import { introText } from './intro-text.js';
import { LOGO_SPACE, logoRect } from './logo-rect.js';
import { logoImage } from './logo-image.js';

/** What a card shows: the clip's words, its mark, and the line under them. */
export interface CardFace {
  readonly title: string;
  readonly description: string;
  readonly stamp: string;
  readonly logo: string;
}

// The card's words are measured once for a face and a picture size, not once per frame.
let cached: { key: string; text: readonly Annotation[] } | null = null;

/**
 * Lay the card's background: the frame `paint` draws, brought down to `CARD_BG_ALPHA` over
 * black, so the branding reads over it and the frame is a backdrop rather than the subject.
 * `paint` draws the frame at full strength; the dimming is this module's, in one place.
 */
export function drawCardBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  paint: () => void,
): void {
  ctx.save();
  ctx.globalAlpha = 1;
  paint();
  ctx.globalAlpha = 1 - CARD_BG_ALPHA;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Draw the card's logo and its words over the frame already on the canvas. */
export function drawCard(ctx: CanvasRenderingContext2D, face: CardFace, w: number, h: number): void {
  const image = face.logo ? logoImage(face.logo) : null;
  if (image && image.width > 0 && image.height > 0) {
    const rect = logoRect({ w, h }, image);
    ctx.save();
    ctx.shadowColor = 'rgba(2,3,8,0.72)';
    ctx.shadowBlur = Math.max(2, h * 0.02);
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
  }
  drawAnnotations(ctx, w, h, cardText(face, w, h), null);
}

function cardText(face: CardFace, w: number, h: number): readonly Annotation[] {
  const key = `${face.title}\u0000${face.description}\u0000${face.stamp}\u0000${face.logo}\u0000${w}x${h}`;
  if (cached?.key !== key) {
    // With a logo above them, the words are stacked in what is left of the card rather
    // than over the whole of it.
    cached = { key, text: introText(face.title, face.description, face.stamp, { w, h }, face.logo ? LOGO_SPACE : 0) };
  }
  return cached.text;
}
