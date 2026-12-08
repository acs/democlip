// The automation surface: the app's own operations, driven the way the MCP server drives
// them, and **what a person sees** when a change lands.
//
// The gate is checked in both states, because "published only when the page asked" is the
// promise that keeps a normal page just the app. The recording half is driven with the
// stand-in share, so the app's handling of a share is covered; the real picker stays the
// user's session.
//
// What is a rule rather than a page — a refused stretch, a kind the app does not have, a value
// the kind will not take, the undo's own book-keeping — is proved in node beside the operation
// (`src/ui/agent/surface.test.ts`, `edit.test.ts`) and is not booted a browser for. What a
// person must be able to *see* is here.

import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { boot } from '../helpers/app.js';
import { makeTakes } from '../fixtures/takes.js';
import { activationAtShare, askedFor, installStandInShare } from '../helpers/stand-ins.js';
import { probeFile } from '../helpers/exports.js';
import { pageModule } from '../helpers/page-module.js';

const HOOKS = pageModule('e2e/support/app-hooks.ts');

interface SurfaceWindow {
  democlip?: Record<string, unknown>;
}

/**
 * Reach the surface in the page and call one of its operations — or read one of its values,
 * when the path names a property rather than a method.
 */
async function call<T>(page: Page, path: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ({ path, args }) => {
      const surface = (globalThis as unknown as SurfaceWindow).democlip;
      if (!surface) throw new Error('the page has no automation surface');
      const parts = path.split('.');
      let owner: unknown = surface;
      for (const part of parts.slice(0, -1)) {
        owner = (owner as Record<string, unknown> | undefined)?.[part];
      }
      const value = (owner as Record<string, unknown> | undefined)?.[parts[parts.length - 1]];
      if (typeof value === 'function') {
        return (value as (...a: unknown[]) => unknown).apply(owner, args) as unknown;
      }
      if (value === undefined) throw new Error(`the app offers no ${path}`);
      return value;
    },
    { path, args },
  ) as Promise<T>;
}

const published = (page: Page): Promise<string> =>
  page.evaluate(() => typeof (globalThis as unknown as SurfaceWindow).democlip);

/** Seed one four-second take and put the app in the review. */
async function reviewed(page: Page): Promise<void> {
  const app = boot(page);
  await app.gotoAgent();
  const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 4 });
  await app.seed(takes);
  await app.review();
}

/** The arrow's own shape: a tail and a head, as fractions of the picture. */
function arrowPoints(x0: number, y0: number, x1: number, y1: number): Record<string, unknown> {
  return { from: { x: x0, y: y0 }, to: { x: x1, y: y1 } };
}

/** A solid magenta picture, 8×8: enough to decode, and a colour the app never paints. */
const MAGENTA_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAE0lEQVR4nGP4z/D/Pz7MMDIUAACD5r9BB2dd7wAAAABJRU5ErkJggg==';

/**
 * Whether two points of the preview hold magenta, each as fractions of the picture. The frame
 * is read in one go so both points come from the same paint.
 */
async function pixelsAt(page: Page, points: ReadonlyArray<readonly [number, number]>): Promise<boolean[]> {
  return page.evaluate(spots => {
    const canvas = document.querySelector<HTMLCanvasElement>('#preview');
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return spots.map(() => false);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    return spots.map(([fx, fy]) => {
      // A few pixels around the spot, so a hairline of anti-aliasing does not decide it.
      const cx = Math.round(fx * (width - 1));
      const cy = Math.round(fy * (height - 1));
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const at = (y * width + x) * 4;
          if (Math.abs(data[at] - 255) <= 8 && Math.abs(data[at + 1]) <= 8 && Math.abs(data[at + 2] - 255) <= 8) return true;
        }
      }
      return false;
    });
  }, points as Array<[number, number]>);
}

const ARROW_RED = '#e53e3e';      // the arrow's own colour
const PALETTE_GREEN = '#38a169';  // another colour the palette holds

/** How much of each colour the preview holds right now, counted in one read. */
async function arrowColours(page: Page): Promise<{ red: number; green: number }> {
  return page.evaluate(([redCss, greenCss]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#preview');
    if (!canvas) return { red: -1, green: -1 };
    const context = canvas.getContext('2d');
    if (!context) return { red: -1, green: -1 };
    const want = (css: string): number[] => [1, 3, 5].map(at => parseInt(css.slice(at, at + 2), 16));
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 8;
    const red = want(redCss);
    const green = want(greenCss);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let reds = 0;
    let greens = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (near(data[at], red[0]) && near(data[at + 1], red[1]) && near(data[at + 2], red[2])) reds++;
      else if (near(data[at], green[0]) && near(data[at + 1], green[1]) && near(data[at + 2], green[2])) greens++;
    }
    return { red: reds, green: greens };
  }, [ARROW_RED, PALETTE_GREEN]);
}

/**
 * Wait until the arrow is painted in one colour and not the other. A *state*, not a single
 * read: the seek draws asynchronously, so one read can catch a frame half painted — or blank.
 */
async function expectArrowPainted(page: Page, colour: 'red' | 'green'): Promise<void> {
  await expect.poll(async () => {
    const counts = await arrowColours(page);
    return colour === 'red'
      ? counts.red > 10 && counts.green === 0
      : counts.green > 10 && counts.red === 0;
  }).toBe(true);
}

test('the surface is published only on a page that asked, and refuses what a hand must do or a stranger’s post', async ({ page }) => {
  // The publishing service is out of reach, so a post that was attempted would fail loudly
  // rather than quietly succeed. The app's own font stylesheet is not the service, so only
  // what would reach Bluesky is counted.
  const toTheService: string[] = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return route.continue();
    if (/bluesky|bsky|atproto/i.test(url)) toTheService.push(url);
    return route.abort();
  });

  const app = boot(page);
  await app.goto();
  expect(await published(page)).toBe('undefined');
  // The badge is the visible half of the same gate, so it is absent too — not merely hidden
  // behind a class that a stray rule could reveal.
  await expect(page.locator('#agent-chip')).toBeHidden();
  // Nothing was published to be found, and using the app does not publish it.
  expect(await page.evaluate(() => Object.keys(globalThis).filter(k => k === 'democlip'))).toEqual([]);
  await app.sources();
  await page.locator('#screen-btn').click();
  expect(await published(page)).toBe('undefined');

  await app.gotoAgent();
  expect(await published(page)).toBe('object');
  // And the page says so, in the header's own chip family, beside the status chip.
  const badge = page.locator('#agent-chip');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText('Agent');
  await expect(page.locator('#s-text')).toHaveText('Ready');   // announced, not drawn
  // The tooltip is the whole of the explanation, and it has to be an explanation, not a label.
  const title = (await badge.getAttribute('title')) ?? '';
  expect(title).toMatch(/agent/i);
  expect(title.length).toBeGreaterThan(40);
  // The version the surface reports is the app's own: the same one the header wears.
  const version = await call<string>(page, 'version');
  expect((await page.locator('#ver').textContent()) ?? '').toBe(`v${version}`);

  // What a person must do by hand is refused, with the reason: choosing what is shared is a
  // hand's, in the browser's own picker, and a take needs a source.
  const shared = await call<{ ok: boolean; reason: string }>(page, 'takes.turnSourceOn', 'screen');
  expect(shared.ok).toBe(false);
  expect(shared.reason).toContain('picker');
  const started = await call<{ ok: boolean; reason: string }>(page, 'takes.start');
  expect(started.ok).toBe(false);
  expect(started.reason).toContain('microphone');

  // A publish with nobody signed in is a result an agent can read, and nothing is sent: no
  // post was attempted at all.
  const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 4 });
  await app.seed(takes);
  await app.review();
  const refused = await call<{ ok: boolean; reason: string }>(page, 'out.publish', { text: 'hello' });
  expect(refused.ok).toBe(false);
  expect(refused.reason).toContain('signed in');
  expect(toTheService).toEqual([]);
});

test('the surface edits the clip and its annotations, and the app’s undo takes each change back', async ({ page }) => {
  await reviewed(page);

  const before = await call<{ length: number; takes: unknown[]; cuts: unknown[] }>(page, 'describe');
  expect(before.length).toBeCloseTo(4);
  expect(before.takes).toHaveLength(1);
  expect(before.cuts).toHaveLength(0);

  // Half of the clip, through the surface's own operation: what a person sees is the chip, the
  // undo offered, and a shorter clip.
  const cut = await call<{ ok: boolean; removed: number }>(page, 'edit.cut', 0.25, 0.5);
  expect(cut.ok).toBe(true);
  expect(cut.removed).toBeCloseTo(1);
  await expect(page.locator('#t-cut')).toContainText('CUT');
  await expect(page.locator('#cut-undo')).toBeVisible();
  await expect(page.locator('#t-clip')).toHaveText('3.00s');

  // The person presses the app's own undo — not the surface's — which takes the change back in
  // one action, whoever made it.
  await page.locator('#cut-undo').click();
  await expect(page.locator('#t-clip')).toHaveText('4.00s');

  // A clip property, set and read back through the surface.
  // The undone cut is selected again — the app's own answer, so the section offers the cut once
  // more — and while a section is up the header carries the cut's actions, not the undo. Clear
  // it, as a click elsewhere on the timeline would, so the property below is what the undo holds.
  await page.evaluate(async url => {
    const { selection } = await import(/* @vite-ignore */ url);
    selection.clear();
  }, HOOKS);
  const set = await call<{ ok: boolean; value: string }>(page, 'edit.setClipProperty', 'title', 'Set by an agent');
  expect(set).toEqual({ ok: true, value: 'Set by an agent' });
  const described = await call<{ properties: Array<{ id: string; value: string }> }>(page, 'describe');
  expect(described.properties.find(property => property.id === 'title')).toMatchObject({ value: 'Set by an agent' });

  // And the app's own undo, which says what it took back, puts the property away again.
  await expect(page.locator('#cut-undo')).toBeVisible();
  await expect(page.locator('#t-cut')).toHaveText('TITLE');
  await page.locator('#cut-undo').click();
  await expect.poll(async () =>
    (await call<{ properties: Array<{ id: string; value: string }> }>(page, 'describe'))
      .properties.find(property => property.id === 'title')?.value ?? '',
  ).toBe('');

  // An arrow: made, marked on the lane, and described.
  const made = await call<{ ok: boolean; id?: string }>(page, 'edit.annotate', 'arrow', {
    span: { s: 0.1, e: 0.9 },
    ...arrowPoints(0.2, 0.3, 0.7, 0.7),
  });
  expect(made.ok).toBe(true);
  await expect(page.locator('#tl-annots > *')).not.toHaveCount(0);
  const withArrow = await call<{ annotations: Array<{ id: string; kind: string }> }>(page, 'describe');
  expect(withArrow.annotations).toHaveLength(1);
  expect(withArrow.annotations[0].kind).toBe('arrow');

  // The clipboard's picture is placed as an image annotation, and painted where it was asked to
  // go — inside the rect and not outside, so a picture that failed to decode would leave the
  // frame bare.
  const image = await call<{ ok: boolean; id?: string }>(page, 'edit.annotate', 'image', {
    span: { s: 0.1, e: 0.9 },
    x: 0.3, y: 0.3, width: 0.4,
    picture: { type: 'image/png', data: MAGENTA_PNG },
  });
  expect(image.ok).toBe(true);
  await call(page, 'view.seek', 1.5);
  await expect.poll(async () => {
    const at = await pixelsAt(page, [[0.5, 0.5], [0.9, 0.5]]);
    return at[0] && !at[1];
  }).toBe(true);

  // Without a picture there is nothing to place: a refusal, and the clip as it was.
  const refused = await call<{ ok: boolean; reason: string }>(page, 'edit.annotate', 'image', { span: { s: 0.1, e: 0.9 } });
  expect(refused.ok).toBe(false);
  expect(refused.reason).toContain('picture');
  const after = await call<{ annotations: unknown[] }>(page, 'describe');
  expect(after.annotations).toHaveLength(2);

  // A colour the palette holds repaints the arrow — the red gone and the green there instead,
  // which is a fact about what the layer painted.
  await call(page, 'view.seek', 1.5);
  await expectArrowPainted(page, 'red');
  const changed = await call<{ ok: boolean; value: string }>(page, 'edit.setProperty', made.id ?? '', 'colour', PALETTE_GREEN);
  expect(changed.ok).toBe(true);
  const properties = await call<{ annotations: Array<{ properties: Array<{ id: string; value: string }> }> }>(page, 'describe');
  expect(properties.annotations[0].properties[0]).toMatchObject({ id: 'colour', value: PALETTE_GREEN });
  await call(page, 'view.seek', 1.5);
  await expectArrowPainted(page, 'green');

  // A colour the palette does not hold is refused, rather than silently becoming the kind's
  // default and reporting success; and the app's own undo takes the whole change back.
  const bad = await call<{ ok: boolean; reason: string }>(page, 'edit.setProperty', made.id ?? '', 'colour', 'lime');
  expect(bad.ok).toBe(false);
  expect(bad.reason).toContain('lime');
  const undone = await call<{ ok: boolean; change: string }>(page, 'edit.undo');
  expect(undone).toEqual({ ok: true, change: 'annotation-changed' });
  await call(page, 'view.seek', 1.5);
  await expectArrowPainted(page, 'red');

  // A lens over the detail, at the centre, a 30% radius and a 3× zoom.
  const lens = await call<{ ok: boolean; id?: string }>(page, 'edit.annotate', 'magnifier', {
    span: { s: 0.1, e: 0.9 },
    x: 0.5, y: 0.5, radius: 0.3, zoom: 3,
  });
  expect(lens.ok).toBe(true);
  await expect(page.locator('#tl-annots > *')).toHaveCount(3);

  // The agent reads the lens's own numbers, not a guess: its centre, radius and zoom.
  const withLens = await call<{
    annotations: Array<{ id: string; kind: string; geometry: { x: number; y: number; radius: number; zoom: number } }>;
  }>(page, 'describe');
  expect(withLens.annotations).toHaveLength(3);
  expect(withLens.annotations.find(annotation => annotation.kind === 'magnifier')).toMatchObject({
    kind: 'magnifier',
    geometry: { x: 0.5, y: 0.5, radius: 0.3, zoom: 3 },
  });

  // A zoom the kind takes lands on the lens and in the description.
  const zoomed = await call<{ ok: boolean; value: string }>(page, 'edit.setProperty', lens.id ?? '', 'zoom', '4');
  expect(zoomed.ok).toBe(true);
  const afterZoom = await call<{ annotations: Array<{ kind: string; geometry: { zoom: number } }> }>(page, 'describe');
  expect(afterZoom.annotations.find(annotation => annotation.kind === 'magnifier')?.geometry.zoom).toBe(4);

  // Removing it takes the lens away; the app's own undo brings it back whole.
  const removed = await call<{ ok: boolean; kind: string }>(page, 'edit.remove', lens.id ?? '');
  expect(removed).toEqual({ ok: true, kind: 'magnifier' });
  await expect(page.locator('#tl-annots > *')).toHaveCount(2);
  const lensUndone = await call<{ ok: boolean; change: string }>(page, 'edit.undo');
  expect(lensUndone).toEqual({ ok: true, change: 'annotation-removed' });
  await expect(page.locator('#tl-annots > *')).toHaveCount(3);
});

test('a source press carries the activation the picker needs, and an export through the surface writes the file', async ({ page }) => {
  // The press for the screen source is delivered as a real input event, because the browser
  // only opens the picker for a transient activation — which is what is asserted.
  await installStandInShare(page);
  const app = boot(page);
  await app.gotoAgent();
  await app.sources();
  await page.locator('#screen-btn').click();
  await expect.poll(async () => (await askedFor(page)) !== null).toBe(true);
  expect(await activationAtShare(page)).toBe(true);

  const started = await call<{ ok: boolean }>(page, 'takes.start');
  expect(started.ok).toBe(true);
  await expect(page.locator('#rec-badge')).toHaveClass(/on/);   // the REC badge: a take is running
  // A moment of real recording, so the take has a length.
  await page.waitForTimeout(600);
  const stopped = await call<{ ok: boolean; take?: { index: number; seconds: number } }>(page, 'takes.stop');
  expect(stopped.ok).toBe(true);
  expect(stopped.take?.index).toBe(0);
  expect(stopped.take?.seconds ?? 0).toBeGreaterThan(0);
  const described = await call<{ takes: unknown[] }>(page, 'describe');
  expect(described.takes).toHaveLength(1);

  // An export through the surface writes the file a person would get, holding the edit: a
  // target the app does not write is refused, naming it, before anything is encoded.
  await reviewed(page);
  const refused = await call<{ ok: boolean; reason: string }>(page, 'out.export', 'gif');
  expect(refused.ok).toBe(false);
  expect(refused.reason).toContain('gif');

  await call(page, 'edit.cut', 0.25, 0.5);
  await call(page, 'edit.annotate', 'arrow', { span: { s: 0.1, e: 0.9 }, ...arrowPoints(0.3, 0.4, 0.7, 0.6) });
  const download = page.waitForEvent('download');
  const exported = await call<{ ok: boolean; filename: string }>(page, 'out.export', 'webm');
  expect(exported.ok).toBe(true);
  const file = await download;
  const path = await file.path();
  if (!path) throw new Error('the export wrote no file');
  const bytes = await readFile(path);
  expect(bytes.byteLength).toBeGreaterThan(1000);

  // The file is the clip the person watched: the cut is in it, so it is shorter.
  const duration = (await probeFile(page, bytes, 'video/webm')).duration;
  expect(duration).toBeGreaterThan(2);
  expect(duration).toBeLessThan(4);
});

test('new_clip starts over — the clip is cleared, the app’s own New behind it', async ({ page }) => {
  // A clip is open in the review, with a take and an edit on it.
  await reviewed(page);
  await call(page, 'edit.annotate', 'arrow', { span: { s: 0.1, e: 0.9 }, ...arrowPoints(0.3, 0.4, 0.7, 0.6) });
  const before = await call<{ takes: unknown[]; annotations: unknown[] }>(page, 'describe');
  expect(before.takes).toHaveLength(1);
  expect(before.annotations.length).toBeGreaterThan(0);

  // The app's own New: the clip in front of the person is cleared.
  expect(await call<{ ok: boolean }>(page, 'newClip')).toEqual({ ok: true });
  const after = await call<{ length: number; takes: unknown[]; annotations: unknown[] }>(page, 'describe');
  expect(after.length).toBe(0);
  expect(after.takes).toEqual([]);
  expect(after.annotations).toEqual([]);

  // What a person sees: the review's own controls are put away — no Export, no clip settings.
  await expect(page.locator('#exp-stack')).toBeHidden();
  await expect(page.locator('#props-btn')).toBeHidden();
});
