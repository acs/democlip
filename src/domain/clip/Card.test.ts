import { describe, expect, it } from 'vitest';

import { Card, CARD_BG_OPACITY } from './Card.js';
import { MAX_OPACITY, MIN_OPACITY } from '../annotation/AnnotationOpacity.js';
import { Span } from './Span.js';
import { TextAnnotation } from '../annotation/TextAnnotation.js';

// The card a clip wears: its background (the frame it holds and the strength it is laid at), the
// annotations drawn over it, and its duration. A value, and its rules.

const words = (): TextAnnotation =>
  TextAnnotation.create(Span.of(0, 1), { text: 'A demo', x: 0.1, y: 0.4, width: 0.5, height: 0.1 })!;

describe('Card', () => {
  it('is a card with the background, the annotations and the duration it was given', () => {
    const annotation = words();
    const card = Card.of({ at: 5.5, opacity: CARD_BG_OPACITY }, [annotation], 2);
    expect(card).toMatchObject({
      background: { at: 5.5, opacity: CARD_BG_OPACITY },
      seconds: 2,
    });
    expect(card?.annotations).toEqual([annotation]);
  });

  it('is no card with no time to show it in', () => {
    expect(Card.of({ at: 0, opacity: CARD_BG_OPACITY }, [], 0)).toBeNull();
    expect(Card.of({ at: 0, opacity: CARD_BG_OPACITY }, [], -2)).toBeNull();
  });

  it('holds the background strength as its own, clamped into range', () => {
    expect(Card.of({ at: 0, opacity: 2 }, [], 2)?.background.opacity).toBe(MAX_OPACITY);
    expect(Card.of({ at: 0, opacity: 0 }, [], 2)?.background.opacity).toBe(MIN_OPACITY);
    expect(Card.of({ at: 0, opacity: Number.NaN }, [], 2)?.background.opacity).toBe(CARD_BG_OPACITY);
    expect(CARD_BG_OPACITY).toBe(0.5);
  });

  it('pulls the background moment to the recording’s own start or later', () => {
    expect(Card.of({ at: -3, opacity: CARD_BG_OPACITY }, [], 2)?.background.at).toBe(0);
  });

  it('carries the annotations it was given, in order', () => {
    const first = words();
    const second = words();
    expect(Card.of({ at: 0, opacity: CARD_BG_OPACITY }, [first, second], 2)?.annotations).toEqual([first, second]);
  });
});
