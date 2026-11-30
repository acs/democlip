// The card, drawn the one way: the clip's mark above its words, over whatever frame the card holds.
//
// The export renderer, the review and the strip all draw through here, so the card a person watches
// at the head of the timeline and the card written into a file are made by the same code and cannot
// drift. The frame under it — the recording's middle, held still — is drawn by the caller, because
// the export draws it from the decoder and the review from the element. The card's own strength is
// the card's (`background.opacity`), so a change to it is one edit and cannot disagree with the file.
//
// The mark and the words are the card's **annotations**, of the kinds the app already has, so the
// one annotation layer draws them: the mark (an image annotation) with a drop shadow so it reads
// over whatever frame the card holds, and the words (text annotations) without one.

import type { Card } from '../../domain/clip/Card.js';
import { ImageAnnotation } from '../../domain/annotation/ImageAnnotation.js';
import { drawAnnotations } from '../annotating/annotation-layer.js';

/**
 * Lay the card's background: the frame `paint` draws, brought down to the card's own opacity over
 * black, so the branding reads over it and the frame is a backdrop rather than the subject.
 * `paint` draws the frame at full strength; the dimming is this module's, in one place.
 */
export function drawCardBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  card: Card,
  paint: () => void,
): void {
  ctx.save();
  ctx.globalAlpha = 1;
  paint();
  ctx.globalAlpha = 1 - card.background.opacity;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Draw the card's mark and its words over the frame already on the canvas. */
export function drawCard(ctx: CanvasRenderingContext2D, card: Card, w: number, h: number): void {
  const mark = card.annotations.find(
    (annotation): annotation is ImageAnnotation => annotation instanceof ImageAnnotation,
  ) ?? null;
  if (mark) {
    ctx.save();
    ctx.shadowColor = 'rgba(2,3,8,0.72)';
    ctx.shadowBlur = Math.max(2, h * 0.02);
    drawAnnotations(ctx, w, h, [mark]);
    ctx.restore();
  }
  const words = mark ? card.annotations.filter(annotation => annotation !== mark) : card.annotations;
  drawAnnotations(ctx, w, h, words);
}
