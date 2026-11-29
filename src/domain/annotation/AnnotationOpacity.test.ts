import { describe, expect, it } from 'vitest';

import {
  DEFAULT_OPACITY, MAX_OPACITY, MIN_OPACITY, OPACITY_STEP, isOpacity, opacityOf,
} from './AnnotationOpacity.js';

// How strongly an annotation is drawn: one number, one range, one default, and what an
// unknown value becomes — proved without a canvas because it is arithmetic.

describe('the annotation opacity', () => {
  it('is fully opaque by default, and never fully invisible', () => {
    expect(DEFAULT_OPACITY).toBe(MAX_OPACITY);
    expect(DEFAULT_OPACITY).toBe(1);
    expect(MIN_OPACITY).toBeGreaterThan(0);
    expect(OPACITY_STEP).toBeGreaterThan(0);
  });

  it('knows an opacity an annotation may be drawn at', () => {
    expect(isOpacity(MIN_OPACITY)).toBe(true);
    expect(isOpacity(MAX_OPACITY)).toBe(true);
    expect(isOpacity(0.5)).toBe(true);
    expect(isOpacity(MIN_OPACITY - 0.01)).toBe(false);
    expect(isOpacity(MAX_OPACITY + 0.01)).toBe(false);
    expect(isOpacity(0)).toBe(false);
    expect(isOpacity('0.5')).toBe(false);
    expect(isOpacity(Number.NaN)).toBe(false);
    expect(isOpacity(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('reads an unknown value as the fallback, and clamps one that is out of range', () => {
    expect(opacityOf(0.5)).toBe(0.5);
    expect(opacityOf(0.05)).toBe(MIN_OPACITY);       // pulled up to the floor, not hidden
    expect(opacityOf(2)).toBe(MAX_OPACITY);
    expect(opacityOf(undefined)).toBe(DEFAULT_OPACITY);
    expect(opacityOf('0.5')).toBe(DEFAULT_OPACITY);
    expect(opacityOf(Number.NaN)).toBe(DEFAULT_OPACITY);
    expect(opacityOf(undefined, 0.5)).toBe(0.5);     // a kind's own fallback
  });
});
