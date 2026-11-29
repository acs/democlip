// How strongly an annotation is painted over the picture.
//
// One number per annotation, between `MIN_OPACITY` and `MAX_OPACITY`: how much of what is
// drawn shows against what is under it, so a mark can be laid lightly — a **watermark**, a
// hint — without being hidden or turned off. The rule — which values are opacities, and what
// an unknown one becomes — lives here once, so a kind carries an opacity without copying the
// range or the check, exactly as it carries a colour without copying the palette.
//
// The default is **fully opaque**: an annotation is as solid as anything else the app draws
// until it is told otherwise, and a clip written before opacity existed reads back that way.
// The floor is not zero: an annotation at no strength is one nobody can see, and hiding a
// mark is what taking it away is for.

export const MIN_OPACITY = 0.1;
export const MAX_OPACITY = 1;
export const DEFAULT_OPACITY = 1;

/** What one press of − or + changes an opacity by, in the annotation's preferences. */
export const OPACITY_STEP = 0.1;

const clamp = (v: number): number => (v < MIN_OPACITY ? MIN_OPACITY : v > MAX_OPACITY ? MAX_OPACITY : v);

/** Is this an opacity an annotation may be drawn at? */
export function isOpacity(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_OPACITY && value <= MAX_OPACITY;
}

/** The opacity `value` means, clamped into range, or the fallback when it is not a number. */
export function opacityOf(value: unknown, fallback: number = DEFAULT_OPACITY): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value) : fallback;
}
