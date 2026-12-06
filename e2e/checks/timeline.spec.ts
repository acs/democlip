// The timeline and the clip it shows: the strip and the sum of the takes, the one frame a
// clip of differently-sized takes plays and exports in, the clip kept across a reload with
// its size derived rather than set, and a section cut out and taken back.
//
// The takes are edited from the app's own model here, never recorded, so the checks drive
// exactly what a person would see.

import { expect, test, type Page } from '@playwright/test';
import { boot } from '../helpers/app.js';
import { makeTakes } from '../fixtures/takes.js';
import { pageModule } from '../helpers/page-module.js';
import { exportFile, frameCounts, meanLumaIn, probeFile } from '../helpers/exports.js';

const HOOKS = pageModule('e2e/support/app-hooks.ts');

/** The preview canvas's own size — what the review draws every take into. */
const canvasSize = (page: Page): Promise<{ width: number; height: number }> =>
  page.evaluate(() => {
    const canvas = document.getElementById('preview') as HTMLCanvasElement;
    return { width: canvas.width, height: canvas.height };
  });

/** The clip's own size, from the app's model. */
const clipSize = (page: Page): Promise<string | null> =>
  page.evaluate(async (url) => {
    const { session } = await import(/* @vite-ignore */ url);
    return session.clip.size()?.toString() ?? null;
  }, HOOKS);

test('a clip of fixture takes shows its strip and sum, its frame follows the largest take, and a portrait cell keeps its shape', async ({ page }) => {
  const app = boot(page);
  await app.goto();

  // The length is the sum of the takes, never a field beside them, and the strip is built by
  // seeking the element through the clip: 22 cells.
  const takes = await makeTakes(
    page,
    { width: 600, height: 400, seconds: 1.2 },
    { width: 1280, height: 720, seconds: 1.2 },
  );
  await app.seed(takes);
  await app.review();
  expect(await app.clipLength()).toBeCloseTo(2.4, 2);
  await expect(page.locator('#t-clip')).toHaveText('2.40s');
  await expect(page.locator('#thumbs canvas')).toHaveCount(22);

  // A clip of takes whose own pictures differ plays and exports in one frame: the largest.
  const mixed = await makeTakes(page, { width: 640, height: 360, seconds: 1 }, { width: 960, height: 540, seconds: 1 });
  await app.seed(mixed);
  await app.review();
  await expect.poll(() => clipSize(page)).toBe('960x540');
  await expect.poll(() => canvasSize(page)).toEqual({ width: 960, height: 540 });
  const bytes = await exportFile(page, '#exp-webm');
  expect(await probeFile(page, bytes, 'video/webm')).toMatchObject({ width: 960, height: 540 });

  // A larger take arrives: the clip grows to it and the frame follows. A smaller one does
  // not shrink it.
  const small = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.seed(small);
  await app.review();
  await expect.poll(() => clipSize(page)).toBe('640x360');
  const larger = await makeTakes(page, { width: 1280, height: 720, seconds: 1 });
  await app.add(larger);
  await expect.poll(() => clipSize(page)).toBe('1280x720');
  await expect.poll(() => canvasSize(page)).toEqual({ width: 1280, height: 720 });
  const smaller = await makeTakes(page, { width: 320, height: 180, seconds: 1 });
  await app.add(smaller);
  await expect.poll(() => clipSize(page)).toBe('1280x720');

  // A portrait picture keeps its shape in a cell and is cropped to it, not stretched. The
  // strip's cells are not the picture's shape — a portrait region is an ordinary one.
  const portrait = await makeTakes(page, { width: 360, height: 640, seconds: 1 });
  await app.seed(portrait);
  await app.review();
  const cell = page.locator('#thumbs canvas').first();
  await expect(cell).toBeVisible();
  const bitmap = await cell.evaluate(c => ({ w: c.width, h: c.height }));
  expect(bitmap.h).toBeGreaterThan(bitmap.w);
  expect(bitmap.w / bitmap.h).toBeCloseTo(360 / 640, 2);
  expect(await cell.evaluate(c => getComputedStyle(c).objectFit)).toBe('cover');
});

test('a section becomes a cut, one undo puts it back, and the clip is kept with its size shown', async ({ page }) => {
  const app = boot(page);
  await app.gotoAgent();          // the size is refused to an agent too
  const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 4 });
  await app.seed(takes);
  await app.review();

  // The export's size lives under the Export button, where the button's own word says what
  // the number is.

  // The timeline is drawn over the thumbnail strip, so a click is measured there. Two clicks
  // bound a section and the chip names it; the scissors takes it out and the timeline closes up.
  const box = await page.locator('#thumbs').boundingBox();
  if (!box) throw new Error('no thumbnail strip');
  const y = box.y + box.height / 2;
  const clickAt = (fraction: number) => page.mouse.click(box.x + box.width * fraction, y);

  // One mark: the header keeps to the times, and the mark's own tooltip carries the hint
  // to click again — it is not a line beside the times.
  await clickAt(0.25);
  await expect(page.locator('#t-cut')).toHaveText('');
  await expect(page.locator('#t-cut-wrap')).not.toHaveClass(/on/);
  await expect(page.locator('.tl-mark')).toHaveAttribute('title', /click again to close the section/);

  await clickAt(0.5);
  // The section carries its own label and scissors on the timeline, so the header keeps to
  // nothing: no cut-time text below the transport.
  await expect(page.locator('#t-cut')).toHaveText('');
  await expect(page.locator('#t-cut-wrap')).not.toHaveClass(/on/);
  await expect(page.locator('#tl-marks .tl-sel em')).toContainText('CUT');
  // The section offers the cut alone: the keep/undo button is gone, and a click outside
  // the section is what drops the selection.
  await expect(page.locator('#tl-marks .tl-act')).toHaveCount(1);
  await expect(page.locator('#tl-marks [data-act="keep"]')).toHaveCount(0);
  await page.locator('[data-act="cut"]').click();
  await expect(page.locator('#cut-undo')).toBeVisible();
  await expect(page.locator('#t-clip')).toHaveText('3.00s');   // 1 s of the 4 removed

  // The strip is built by seeking the element through the clip to take its frames, and its last
  // seek would leave the playhead at the end; the review puts it back where the cut left it — at
  // the section's start — so a press of play starts there rather than running out at once.
  const at = (): Promise<number> =>
    page.evaluate(async url => (await import(/* @vite-ignore */ url)).player.time(), HOOKS);
  await expect.poll(async () => {
    const before = await at();
    await page.waitForTimeout(250);
    return Math.abs((await at()) - before) < 0.05;
  }, { timeout: 5_000 }).toBe(true);
  expect(await at()).toBeLessThan(1.5);                        // the cut's start, not the clip's end
  await page.locator('#play-btn').click();
  await expect.poll(at, { timeout: 3_000 }).toBeGreaterThan(1.5);
  await page.locator('#play-btn').click();

  // The one undo brings it back.
  await page.locator('#cut-undo').click();
  await expect(page.locator('#t-clip')).toHaveText('4.00s');

  // The size is shown in the panel as a value, not a control — the largest take, both even,
  // never the person's to set — and an agent is refused the same way.
  await expect.poll(() => clipSize(page)).toBe('1280x720');
  await page.locator('#props-btn').click();
  await expect(page.locator('#clip-prop-menu .prop-value')).toHaveText('1280x720');
  const sizeRow = page.locator('#clip-prop-menu .prop-row').filter({ hasText: 'Clip size' });
  await expect(sizeRow.locator('input')).toHaveCount(0);
  await expect(sizeRow.locator('textarea')).toHaveCount(0);
  await page.locator('#props-btn').click();
  const refused = await page.evaluate(async () => {
    const surface = (globalThis as { democlip?: { edit: { setClipProperty(p: string, v: string): unknown } } }).democlip;
    return surface?.edit.setClipProperty('size', '800x600');
  });
  expect(refused).toMatchObject({ ok: false });
  await expect.poll(() => clipSize(page)).toBe('1280x720');

  // It is kept with the clip — the write is debounced, so wait for the store — and a reload
  // comes back to it, frame and all.
  await expect.poll(async () => page.evaluate(async () => {
    const databases = await indexedDB.databases();
    return databases.some(entry => entry.name === 'democlip');
  })).toBe(true);
  await page.reload();
  await expect.poll(() => app.clipLength()).toBeCloseTo(4, 1);
  await expect.poll(() => clipSize(page)).toBe('1280x720');
  await expect.poll(() => canvasSize(page)).toEqual({ width: 1280, height: 720 });
});

test('P plays the clip forwards and R — or the rewind button — runs the frames backwards', async ({ page }) => {
  // Both directions of the transport, which is how a cut's edge is found exactly: the
  // frames move one way on P and the other on R, each toggle stopping where it is.
  const app = boot(page);
  await app.goto();
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 3 });
  await app.seed(takes);
  await app.review();

  /** Where the playhead holds on the joined clip, from the app's own model. */
  const at = (): Promise<number> =>
    page.evaluate(async url => (await import(/* @vite-ignore */ url)).player.time(), HOOKS);
  /** Park the playhead at a moment and hold the frame there, as a timeline click does. */
  const park = (t: number): Promise<void> =>
    page.evaluate(async ({ url, t }) => {
      const { player } = await import(/* @vite-ignore */ url);
      await player.seekAndDraw(t);
    }, { url: HOOKS, t });

  // Play is the transport's primary control: it is drawn larger than Rewind, so a person
  // reads it first.
  const play = await page.locator('#play-btn').boundingBox();
  const rev = await page.locator('#rew-btn').boundingBox();
  expect(play!.width).toBeGreaterThan(rev!.width);
  expect(play!.height).toBeGreaterThan(rev!.height);

  // The strip is built by seeking the element through the clip, and its own seek would move
  // the playhead under the transport; wait until it has landed before asking for anything.
  await expect.poll(async () => {
    const before = await at();
    await page.waitForTimeout(250);
    return Math.abs((await at()) - before) < 0.05;
  }, { timeout: 5_000 }).toBe(true);

  // P plays forwards, as the ▶ button does; P again stops where the playhead is.
  await park(0);
  await page.keyboard.press('p');
  await expect.poll(at, { timeout: 3_000 }).toBeGreaterThan(0.4);
  await page.keyboard.press('p');
  const stopped = await at();
  await page.waitForTimeout(300);
  expect(Math.abs((await at()) - stopped)).toBeLessThan(0.2);

  // The rewind button, before ▶, is the same transport the other way: it runs the frames
  // backwards, and toggles — pressed again it holds the frame it has reached.
  await park(2.5);
  await page.locator('#rew-btn').click();
  await expect.poll(at, { timeout: 3_000 }).toBeLessThan(2.3);
  await expect(page.locator('#rew-btn')).toHaveAttribute('aria-label', 'Pause');
  await page.locator('#rew-btn').click();
  const held = await at();
  await page.waitForTimeout(300);
  expect(Math.abs((await at()) - held)).toBeLessThan(0.2);

  // The R key does the same, and left to run it stops itself at the start rather than past it.
  await page.keyboard.press('r');
  await expect.poll(at, { timeout: 3_000 }).toBeLessThan(held - 0.2);
  await page.keyboard.press('r');
  const heldAgain = await at();
  await page.waitForTimeout(300);
  expect(Math.abs((await at()) - heldAgain)).toBeLessThan(0.2);
  await page.keyboard.press('r');
  await expect.poll(at, { timeout: 6_000 }).toBeLessThan(0.05);
});

test('the title card is a real head of the timeline, and the file is exactly that timeline', async ({ page }) => {
  // The card is not something the export adds on its own: turning the preference on puts it on
  // the timeline — its own two seconds at the head — and every file is written from that.
  const app = boot(page);
  await app.goto();
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 3 });
  await app.seed(takes);

  // A clip that asks for a card: a title, and the switch. Set on the model, as a panel edit is.
  await page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    session.clip.setProperty('title', 'A demo');
    session.clip.setProperty('addToExport', 'true');
  }, HOOKS);
  await app.review();

  const cardSeconds = (): Promise<number> =>
    page.evaluate(async url => (await import(/* @vite-ignore */ url)).cardSecondsNow(), HOOKS);

  // The card is two seconds of the timeline: the readout is the recording plus the cards the
  // switch asks for — the title card at the head, and the final card at the end — so nothing
  // is left for the export to add.
  expect(await cardSeconds()).toBe(2);
  await expect(page.locator('#t-clip')).toHaveText('7.00s');

  // Its room is greyed out and named, so it reads as the clip's branding rather than as
  // recording there is something to do with.
  await expect(page.locator('#tl-card')).toBeVisible();
  await expect(page.locator('#tl-card .tl-card-lbl')).toHaveText('Logo & title');

  // The review opens on the card, and it is drawn: the picture over the clip's first frame is
  // not the bare frame.
  const shot = (): Promise<string> =>
    page.evaluate(() => (document.getElementById('preview') as HTMLCanvasElement).toDataURL());
  const hold = (card: boolean): Promise<void> =>
    page.evaluate(async ({ url, card }) => {
      const { playback } = await import(/* @vite-ignore */ url);
      if (card) playback.holdCard(); else playback.hold(0);
    }, { url: HOOKS, card });
  // What is waited on is the picture changing, not a fixed moment: the frame is drawn once the
  // seek lands, and the card once its mark has loaded, which is a fetch. The hold is re-asked
  // while waiting — the element refuses one that lands mid-seek, and each state is drawn after
  // a seek of its own.
  const opening = await shot();
  await hold(false);
  await expect.poll(shot, { timeout: 5_000 }).not.toBe(opening);
  const frameShot = await shot();
  await hold(true);
  await expect.poll(shot, { timeout: 5_000 }).not.toBe(frameShot);

  // A break a person typed in the description is a break on the card: the words either side of
  // it are lines of their own, and a description with no break is one line the card wraps.
  const cardLines = (description: string): Promise<string[]> =>
    page.evaluate(async ({ url, description }) => {
      const { introText } = await import(/* @vite-ignore */ url);
      return introText('', description, '', { w: 1280, h: 720 })
        .map(one => (one as unknown as { geometry: { text: string } }).geometry.text);
    }, { url: HOOKS, description });
  expect(await cardLines('One\nTwo')).toEqual(['One', 'Two']);
  expect(await cardLines('One Two')).toEqual(['One Two']);

  // The file is the timeline: as long as the readout says, and opening with the card — a still
  // head, then the recording moving under it.
  const bytes = await exportFile(page, '#exp-webm');
  expect((await probeFile(page, bytes, 'video/webm')).duration).toBeCloseTo(7, 0);
  const head = await meanLumaIn(page, bytes, 'video/webm', 0.5);
  const still = await meanLumaIn(page, bytes, 'video/webm', 1.5);
  const body = await meanLumaIn(page, bytes, 'video/webm', 3.5);
  expect(still).toBeCloseTo(head, 0);                 // the card is held
  expect(Math.abs(body - head)).toBeGreaterThan(1);   // the recording is not

  // The switch off takes the card off the timeline: the readout is the recording alone.
  await page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    session.clip.setProperty('addToExport', '');
  }, HOOKS);
  expect(await cardSeconds()).toBe(0);
  await expect(page.locator('#t-clip')).toHaveText('3.00s');
  await expect(page.locator('#tl-card')).toBeHidden();
});

test('the final card closes the timeline, and the file ends with it', async ({ page }) => {
  // The final card is the title card's twin, at the other end: the switch puts it on the
  // timeline — its own two seconds after the recording — and every file is written from that.
  const app = boot(page);
  await app.goto();
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 3 });
  await app.seed(takes);

  // A clip that asks for a card: a logo, and the switch. Set on the model, as a panel edit is.
  await page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    session.clip.setProperty('logo', 'democlip');
    session.clip.setProperty('addToExport', 'true');
  }, HOOKS);
  await app.review();

  const outroSeconds = (): Promise<number> =>
    page.evaluate(async url => (await import(/* @vite-ignore */ url)).outroSecondsNow(), HOOKS);

  // The final card is two seconds of the timeline: the readout is the recording plus both cards.
  expect(await outroSeconds()).toBe(2);
  await expect(page.locator('#t-clip')).toHaveText('7.00s');

  // Its room is greyed out and named at the end of the strip, where the playhead leaves it.
  await expect(page.locator('#tl-outro')).toBeVisible();
  await expect(page.locator('#tl-outro .tl-card-lbl')).toHaveText('Logo & date');

  // Holding it draws the card, which is not the bare recording frame.
  const shot = (): Promise<string> =>
    page.evaluate(() => (document.getElementById('preview') as HTMLCanvasElement).toDataURL());
  const hold = (which: 'outro' | 'frame'): Promise<void> =>
    page.evaluate(async ({ url, which }) => {
      const { playback } = await import(/* @vite-ignore */ url);
      if (which === 'outro') playback.holdOutro(); else playback.hold(0);
    }, { url: HOOKS, which });
  // What is waited on is the picture changing, not a fixed moment a busy machine can miss: the
  // frame once the seek lands, the card once its mark has loaded. The hold is re-asked while
  // waiting — the element refuses one that lands mid-seek.
  const opening = await shot();
  await hold('frame');
  await expect.poll(shot, { timeout: 5_000 }).not.toBe(opening);
  const frameShot = await shot();
  await hold('outro');
  await expect.poll(shot, { timeout: 5_000 }).not.toBe(frameShot);
  const cardShot = await shot();

  // The URL is the final card's headline: a clip that sets one wears it under the mark — in the
  // review, and in the file, where a clip with none shows the mark and the day line alone.
  const setUrl = (value: string): Promise<void> =>
    page.evaluate(async ({ url, value }) => {
      const { session } = await import(/* @vite-ignore */ url);
      session.clip.setProperty('url', value);
    }, { url: HOOKS, value });
  await setUrl('democlip.example');
  await hold('outro');
  await page.waitForTimeout(150);
  expect(await shot()).not.toBe(cardShot);              // the URL is drawn on the card
  const withUrl = await exportFile(page, '#exp-webm');
  await setUrl('');
  const withoutUrl = await exportFile(page, '#exp-webm');
  const urlFrame = await frameCounts(page, withUrl, 'video/webm', 6.0);
  const bareFrame = await frameCounts(page, withoutUrl, 'video/webm', 6.0);
  expect(urlFrame.light).toBeGreaterThan(bareFrame.light);   // ...and written into the file

  // The file is the timeline: as long as the readout says, and closing with the card — the
  // recording moving under the head, then a still tail.
  expect((await probeFile(page, withoutUrl, 'video/webm')).duration).toBeCloseTo(7, 0);
  const tail = await meanLumaIn(page, withoutUrl, 'video/webm', 6.0);
  const tailAgain = await meanLumaIn(page, withoutUrl, 'video/webm', 6.8);
  const body = await meanLumaIn(page, withoutUrl, 'video/webm', 4.5);
  expect(tailAgain).toBeCloseTo(tail, 0);                // the final card is held
  expect(Math.abs(body - tail)).toBeGreaterThan(1);      // the recording is not

  // The switch off takes the final card off the timeline with the title card.
  await page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    session.clip.setProperty('addToExport', '');
  }, HOOKS);
  expect(await outroSeconds()).toBe(0);
  await expect(page.locator('#t-clip')).toHaveText('3.00s');
  await expect(page.locator('#tl-outro')).toBeHidden();
});

test('the bottom line carries a ruler of seconds, its length at the end, and the position on the playhead', async ({ page }) => {
  // The "NOW · total" readout after the transport is gone: the range line's own room carries a
  // ruler instead — a tick for each second, a label where the seconds fit, the clip's length at
  // the far end — and the exact moment rides the playhead, so the figures are read off the
  // timeline rather than beside the play button.
  const app = boot(page);
  await app.goto();
  const takes = await makeTakes(
    page,
    { width: 1280, height: 720, seconds: 1.2 },
    { width: 1280, height: 720, seconds: 1.2 },
  );
  await app.seed(takes);
  await app.review();

  // The old readout is not there at all: no NOW, no readout block beside the transport.
  await expect(page.locator('.tl-times')).toHaveCount(0);
  await expect(page.locator('#timeline')).not.toContainText('NOW');

  // The ruler is drawn over the range line: a tick for every whole second of the 2.4 s clip
  // (0, 1, 2), and a label for each while they stand far enough apart, in whole seconds.
  const ruler = page.locator('#tl-ruler');
  await expect(ruler).toBeVisible();
  await expect(ruler.locator('.tl-tick')).toHaveCount(3);
  await expect(ruler.locator('.tl-lbl')).toHaveText(['0s', '1s', '2s']);
  // The clip's own length is still stated — at the ruler's far end, where it used to sit after ▶.
  await expect(ruler.locator('#t-clip')).toHaveText('2.40s');

  // A tick sits at its own second: the middle one is at 1 s of 2.40 s across the ruler.
  const oneSecond = await ruler.locator('.tl-lbl', { hasText: '1s' }).boundingBox();
  const box = await ruler.boundingBox();
  if (!oneSecond || !box) throw new Error('no ruler geometry');
  expect((oneSecond.x + oneSecond.width / 2 - box.x) / box.width).toBeCloseTo(1 / 2.4, 1);

  // The ruler costs no extra height: it lies in the range line's own room, above the line.
  await expect(page.locator('.range-wrap #tl-ruler')).toHaveCount(1);
  const line = await page.locator('.range-bg').boundingBox();
  const range = await page.locator('.range-wrap').boundingBox();
  if (!line || !range) throw new Error('no range geometry');
  expect(oneSecond.y + oneSecond.height).toBeLessThanOrEqual(line.y + 1);   // labels over the line
  expect(range.height).toBeLessThanOrEqual(20);                            // no separate ruler row

  // The exact position is the playhead's badge: it reads a seconds figure, and moves with the
  // playhead when the clip is brought to another moment.
  const badge = page.locator('#t-now');
  await expect(badge).toHaveText(/^\d+\.\d\ds$/);
  await page.evaluate(async url => {
    const { playback } = await import(/* @vite-ignore */ url);
    playback.hold(1.8);
  }, HOOKS);
  await expect(badge).toHaveText('1.80s');
  const atOneEight = await badge.boundingBox();
  const head = await page.locator('#playhead').boundingBox();
  if (!atOneEight || !head || !box) throw new Error('no badge geometry');
  expect((atOneEight.x + atOneEight.width / 2 - box.x) / box.width).toBeCloseTo(0.75, 1);
  expect(Math.abs(head.x + head.width / 2 - (atOneEight.x + atOneEight.width / 2))).toBeLessThan(2);
});
