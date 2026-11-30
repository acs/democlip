import { describe, expect, it } from 'vitest';

import { SAMPLE_RECORDING_ID, sampleAskedFor, shouldSeedSample, type SeedFacts } from './sample.js';

describe('the sample gate', () => {
  it('seeds only for a page that asked, with ?sample=1 and nothing else', () => {
    expect(sampleAskedFor('?sample=1')).toBe(true);
    expect(sampleAskedFor('?sample=1&other=x')).toBe(true);
    expect(sampleAskedFor('')).toBe(false);
    expect(sampleAskedFor('?sample=0')).toBe(false);
    expect(sampleAskedFor('?sample')).toBe(false);
    expect(sampleAskedFor('?other=1')).toBe(false);
  });

  it('names the sample under a fixed id, so it is never a second copy', () => {
    expect(SAMPLE_RECORDING_ID).toBe('sample-play-a-score-raw');
  });
});

describe('whether to preload the sample', () => {
  const fresh: SeedFacts = {
    production: true,
    requested: false,
    driven: false,
    freshInstall: true,
    sessionInProgress: false,
    samplePresent: false,
  };

  it('preloads on a fresh production install', () => {
    expect(shouldSeedSample(fresh)).toBe(true);
  });

  it('leaves the dev server alone unless the page asked', () => {
    expect(shouldSeedSample({ ...fresh, production: false })).toBe(false);
    expect(shouldSeedSample({ ...fresh, production: false, requested: true })).toBe(true);
  });

  it('never preloads a page an agent drives, even when asked', () => {
    expect(shouldSeedSample({ ...fresh, driven: true })).toBe(false);
    expect(shouldSeedSample({ ...fresh, driven: true, requested: true })).toBe(false);
  });

  it('honours ?sample=1 on a tenant that is not fresh', () => {
    expect(shouldSeedSample({ ...fresh, freshInstall: false, requested: true })).toBe(true);
    expect(shouldSeedSample({ ...fresh, freshInstall: false })).toBe(false);
  });

  it('never seeds a second copy or interrupts a session holding a take', () => {
    expect(shouldSeedSample({ ...fresh, samplePresent: true })).toBe(false);
    expect(shouldSeedSample({ ...fresh, samplePresent: true, requested: true })).toBe(false);
    expect(shouldSeedSample({ ...fresh, sessionInProgress: true })).toBe(false);
    expect(shouldSeedSample({ ...fresh, sessionInProgress: true, requested: true })).toBe(false);
  });
});
