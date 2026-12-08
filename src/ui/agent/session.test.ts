import { describe, expect, it } from 'vitest';

import { createStarter } from './session.js';

// The session operation: start over. It is the app's own New, so what matters is that it
// runs that flow — and that a busy app is refused in words rather than half-started.

function starterAt(phase: string): { newClip: () => Promise<unknown>; started: () => number } {
  let started = 0;
  const starter = createStarter({ start: async () => { started += 1; } }, () => phase);
  return { newClip: () => starter.newClip(), started: () => started };
}

describe('newClip', () => {
  it('starts over through the app\u2019s own New', async () => {
    const app = starterAt('review');
    expect(await app.newClip()).toEqual({ ok: true });
    expect(app.started()).toBe(1);
  });

  it('starts over from idle — nothing captured, nothing to end', async () => {
    const app = starterAt('idle');
    expect(await app.newClip()).toEqual({ ok: true });
    expect(app.started()).toBe(1);
  });

  it('refuses while a take is in flight, and says to stop it first', async () => {
    const app = starterAt('recording');
    const outcome = await app.newClip();
    expect(outcome).toEqual({ ok: false, reason: expect.stringContaining('stop it first') });
    expect(app.started()).toBe(0);
  });

  it('refuses while the browser is asking what to share', async () => {
    const app = starterAt('starting');
    const outcome = await app.newClip();
    expect(outcome).toEqual({ ok: false, reason: expect.stringContaining('what to share') });
    expect(app.started()).toBe(0);
  });

  it('refuses while the clip is being written', async () => {
    const app = starterAt('encoding');
    const outcome = await app.newClip();
    expect(outcome).toEqual({ ok: false, reason: expect.stringContaining('being written') });
    expect(app.started()).toBe(0);
  });
});
