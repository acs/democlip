// The font a text is measured with, and the measurement itself.
//
// A text annotation's box is in fractions of the picture, but its **width** is only known once the
// words are measured with the font they will be drawn in. That measurement needs a canvas, so it
// lives here — one scratch canvas, made on first use — apart from the kind's own module, so a
// caller that only lays text out (a card's words, a watermark's title line) does not drag the whole
// view in. The kind's renderer and this module use the **same font string**, so what is measured is
// what is drawn.

const FONT_FAMILY = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_WEIGHT = '600';

/** The font a size is drawn — and measured — with, so the two cannot disagree. */
export function fontFor(pixels: number): string {
  return `${FONT_WEIGHT} ${pixels}px ${FONT_FAMILY}`;
}

// One scratch canvas, made on first use. `undefined` is "not asked for yet"; null is "there is no
// canvas here" — a node test, where the measurement is not wanted.
let scratch: CanvasRenderingContext2D | null | undefined;

function context2d(): CanvasRenderingContext2D | null {
  if (scratch !== undefined) return scratch;
  scratch = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  return scratch;
}

/** The width a line measures at a given font-size fraction, as a fraction of the picture. */
export function measureTextWidth(text: string, height: number, picture: { w: number; h: number }): number {
  if (!(picture.w > 0) || !(picture.h > 0)) return 0;
  const context = context2d();
  if (!context) return 0;
  const previous = context.font;
  context.font = fontFor(height * picture.h);
  const measured = context.measureText(text).width;
  context.font = previous;
  return measured / picture.w;
}
