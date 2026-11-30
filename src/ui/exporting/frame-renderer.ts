// The frame renderer the encoder draws through: the annotations, the dissolve at a
// join, the cards the file wears — at its head and at its end, their words and their logo —
// and the preview. It lives in the view layer; the encoder imports no view.

import type { Frame, FrameRendererPort } from '../../application/ports/EncoderPort.js';
import type { Card } from '../../domain/clip/Card.js';
import { drawAnnotations, pictureFor } from '../annotating/annotation-layer.js';
import { DISSOLVE_S, dissolve } from '../clip/dissolve.js';
import { drawCard } from './card-render.js';
import { loadCardMark } from './logo-image.js';
import { el } from '../dom.js';

export class FrameRenderer implements FrameRendererPort {
  /**
   * Load what the cards need before their first frame is encoded: a logo is a file, and a
   * card's first frame has to wear it rather than wait for it. Called by the flows that
   * export or publish; nothing to do for a clip with no logo.
   */
  async prepare(...cards: ReadonlyArray<Card | null | undefined>): Promise<void> {
    await Promise.all(cards.map(card => loadCardMark(card)));
  }

  hold(context: CanvasRenderingContext2D): void {
    dissolve.hold(context.canvas);
  }

  dissolve(context: CanvasRenderingContext2D, since: number): number | null {
    const held = dissolve.canvas();
    const alpha = dissolve.alpha(since);
    if (!held || alpha === null) return null;
    context.save();
    context.globalAlpha = 1;
    context.drawImage(held, 0, 0, context.canvas.width, context.canvas.height);
    context.restore();
    return alpha;
  }

  draw(context: CanvasRenderingContext2D, frame: Frame): void {
    const w = context.canvas.width;
    const h = context.canvas.height;
    // A card at the head or at the end: its logo, and its words as text annotations. Both are
    // drawn at full strength from the card's first frame — a card is read the moment it
    // appears, and its first frame is the poster a player and a file listing show.
    if (frame.card) {
      drawCard(context, frame.card, w, h);
      return;
    }
    // An annotation dissolves in and out at the edges of its stretch, exactly as the
    // review draws it, so the file holds the same soft arrival and departure. A lens
    // reads the frame that was just drawn, so it gets one copy of it before any mark.
    drawAnnotations(context, w, h, frame.annotations, null, {
      at: frame.sourceTime, total: frame.recordingLength, seconds: DISSOLVE_S,
    }, undefined, pictureFor(context, frame.annotations));
  }

  preview(context: CanvasRenderingContext2D): void {
    const preview = el.cv.getContext('2d');
    if (!preview) return;
    preview.drawImage(context.canvas, 0, 0, el.cv.width, el.cv.height);
  }
}

export const frameRenderer = new FrameRenderer();
