import { describe, expect, it } from 'vitest';

import { INTRO_S, OUTRO_S, introFor, outroFor, stampOf } from './intro.js';
import { Clip } from '../../domain/clip/Clip.js';
import { Take } from '../../domain/clip/Take.js';
import type { TakeRepository } from '../../domain/clip/TakeRepository.js';
import type { Card } from '../../domain/clip/Card.js';
import { ImageAnnotation } from '../../domain/annotation/ImageAnnotation.js';
import { TextAnnotation } from '../../domain/annotation/TextAnnotation.js';

// The rule the export and both publishes ask: whether this clip wants a card, and what it shows —
// its background, its mark and its words, all one `Card` value.

class FakeTakes implements TakeRepository {
  private takes: Take[] = [];
  add(blob: Blob, duration: number, picture?: { width: number; height: number } | null, hasAudio = false): Take {
    const take = Take.of(this.takes.length + 1, blob, `blob:${this.takes.length + 1}`, duration, picture, hasAudio);
    this.takes.push(take);
    return take;
  }
  all() { return this.takes; }
  at(index: number) { return this.takes[index]; }
  count() { return this.takes.length; }
  isEmpty() { return !this.takes.length; }
  startOf(index: number) { let at = 0; for (let i = 0; i < index && i < this.takes.length; i++) at += this.takes[i].duration; return at; }
  indexAt(seconds: number) {
    for (let i = 0; i < this.takes.length; i++) if (seconds < this.startOf(i) + this.takes[i].duration) return i;
    return Math.max(0, this.takes.length - 1);
  }
  totalDuration() { return this.takes.reduce((total, take) => total + take.duration, 0); }
  clear() { this.takes = []; }
}

const PICTURE = { width: 640, height: 360 };

const clipOf = (...durations: number[]): Clip => {
  const clip = Clip.empty(new FakeTakes());
  for (const seconds of durations) clip.addTake(new Blob(['x']), seconds, PICTURE);
  return clip;
};

const withWords = (): Clip => {
  const clip = clipOf(4);
  clip.setProperty('title', 'A demo');
  clip.setProperty('description', 'What it shows');
  return clip;
};

const wordsOf = (card: Card | null): string[] =>
  (card?.annotations ?? [])
    .filter((annotation): annotation is TextAnnotation => annotation instanceof TextAnnotation)
    .map(annotation => annotation.geometry.text);

const markOf = (card: Card | null): ImageAnnotation | null =>
  card?.annotations.find((annotation): annotation is ImageAnnotation => annotation instanceof ImageAnnotation) ?? null;

const DAY = new Date(2026, 10, 22, 9, 30);   // 22 November 2026

// A stand-in for the renderer's own measurement, so the rule is proved in node with no canvas:
// any non-empty line gets a width wide enough to be worth drawing.
const measure = (text: string, height: number): number => Math.max(0.05, Math.min(0.8, text.length * height));

describe('introFor', () => {
  it('is no card until the clip asks for one', () => {
    expect(introFor(withWords(), DAY, measure)).toBeNull();
  });

  it('is a card of two seconds when the clip asks, with the day line under the words', () => {
    const clip = withWords();
    clip.setProperty('addToExport', 'true');
    const card = introFor(clip, DAY, measure);
    expect(card?.seconds).toBe(INTRO_S);
    expect(wordsOf(card)).toEqual(['A demo', 'What it shows', '2026-11-22 - DemoClip']);
    expect(INTRO_S).toBe(2);
  });

  it('holds the recording’s middle frame at the card’s own strength', () => {
    const clip = withWords();
    clip.setProperty('addToExport', 'true');
    const card = introFor(clip, DAY, measure);
    expect(card?.background.at).toBeCloseTo(2);       // the middle of a four-second clip
    expect(card?.background.opacity).toBe(0.5);
  });

  it('is a card from one word alone', () => {
    const clip = clipOf(4);
    clip.setProperty('title', 'A demo');
    clip.setProperty('addToExport', 'true');
    expect(wordsOf(introFor(clip, DAY, measure))).toContain('A demo');
  });

  it('is a card even when the clip asks with nothing to say: the day line is always there', () => {
    const clip = clipOf(4);
    clip.setProperty('addToExport', 'true');
    expect(wordsOf(introFor(clip, DAY, measure))).toEqual(['2026-11-22 - DemoClip']);
  });

  it('carries the logo the clip wears as an image annotation, and none at all by default', () => {
    const clip = withWords();
    clip.setProperty('addToExport', 'true');
    clip.setProperty('logo', 'democlip');
    const mark = markOf(introFor(clip, DAY, measure));
    expect(mark?.geometry.imageId).toBe('logo:democlip');
    expect(mark?.geometry.imageAspect).toBeCloseTo(294 / 216, 3);

    expect(markOf(introFor(withWords(), DAY, measure))).toBeNull();       // no card, so no mark
    const plain = clipOf(4);
    plain.setProperty('addToExport', 'true');
    expect(markOf(introFor(plain, DAY, measure))).toBeNull();
  });

  it('is no card for a logo alone: the switch gates the card, as it gates the watermark', () => {
    const clip = clipOf(4);
    clip.setProperty('logo', 'democlip');
    expect(introFor(clip, DAY, measure)).toBeNull();

    clip.setProperty('addToExport', 'true');
    expect(introFor(clip, DAY, measure)?.seconds).toBe(INTRO_S);
    expect(markOf(introFor(clip, DAY, measure))?.geometry.imageId).toBe('logo:democlip');
  });

  it('is no card without a picture to draw it over', () => {
    const clip = Clip.empty(new FakeTakes());
    clip.addTake(new Blob(['x']), 4);                 // a sound-only take: no picture
    clip.setProperty('addToExport', 'true');
    expect(introFor(clip, DAY, measure)).toBeNull();
  });
});

describe('outroFor', () => {
  it('is no card until the clip asks for one', () => {
    expect(outroFor(withWords(), DAY, measure)).toBeNull();
  });

  it('is a card of two seconds when the clip asks, showing only the day line', () => {
    const clip = withWords();
    clip.setProperty('addToExport', 'true');
    const card = outroFor(clip, DAY, measure);
    expect(card?.seconds).toBe(OUTRO_S);
    expect(wordsOf(card)).toEqual(['2026-11-22 - DemoClip']);
    expect(OUTRO_S).toBe(2);
  });

  it('carries the logo the clip wears, and nothing the clip says about itself', () => {
    const clip = withWords();
    clip.setProperty('addToExport', 'true');
    clip.setProperty('logo', 'democlip');
    expect(markOf(outroFor(clip, DAY, measure))?.geometry.imageId).toBe('logo:democlip');
    expect(wordsOf(outroFor(clip, DAY, measure))).not.toContain('A demo');
    expect(wordsOf(outroFor(clip, DAY, measure))).not.toContain('What it shows');
  });

  it('wears the clip’s URL as the card’s headline', () => {
    const clip = clipOf(4);
    clip.setProperty('addToExport', 'true');
    clip.setProperty('url', 'democlip.example');
    // The URL is the final card's headline — the same slot a title takes on the title card —
    // and the clip's own title and description do not reach it.
    expect(wordsOf(outroFor(clip, DAY, measure))).toEqual(['democlip.example', '2026-11-22 - DemoClip']);
  });

  it('is no card for a logo alone: the switch gates it, as it gates the title card', () => {
    const clip = clipOf(4);
    clip.setProperty('logo', 'democlip');
    expect(outroFor(clip, DAY, measure)).toBeNull();

    clip.setProperty('addToExport', 'true');
    expect(outroFor(clip, DAY, measure)?.seconds).toBe(OUTRO_S);
  });
});

describe('stampOf', () => {
  it('writes the day in the person’s own time, as YYYY-MM-DD, and the app’s name', () => {
    expect(stampOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05 - DemoClip');
  });
});
