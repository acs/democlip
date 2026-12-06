// The app loads in a real browser, is ready, and its page is valid HTML.

import { expect, test } from '@playwright/test';
import { boot } from '../helpers/app.js';
import { makeTakes } from '../fixtures/takes.js';

test('the app boots, reads Ready, carries no duplicate ids, and wears the brand red in both themes', async ({ page }) => {
  await boot(page).goto();
  await expect(page.locator('#s-text')).toHaveText('Ready');

  // Duplicate ids are invalid HTML, and they make `getElementById`/`querySelector`
  // ambiguous: the one the code means may not be the one a rule or a check reaches.
  // `web/index.html` had two `id="t-cut"` — the chip and a stray span in the estimate
  // line — which this catches.
  const duplicates = await page.evaluate(() => {
    const counts = new Map<string, number>();
    for (const element of document.querySelectorAll('[id]')) {
      counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
    }
    return [...counts].filter(([, seen]) => seen > 1).map(([id]) => id).sort();
  });
  expect(duplicates).toEqual([]);

  // The action row is one kind of button: Export is the ordinary control — the palette's ink
  // and border, like Import beside it — not a blue of its own.
  const importBtn = await page.locator('#file-btn').evaluate((el) => {
    const c = getComputedStyle(el);
    return { color: c.color, border: c.borderTopColor };
  });
  await expect(page.locator('#btn-exp')).toHaveCSS('color', importBtn.color);
  await expect(page.locator('#btn-exp')).toHaveCSS('border-top-color', importBtn.border);

  // The default theme is dark, where the brand is the record button's own crimson.
  await expect(page.locator('.logo-title-accent')).toHaveCSS('color', 'rgb(229, 62, 62)');
  await expect(page.locator('#help-more')).toHaveCSS('color', 'rgb(229, 62, 62)');

  // The light theme deepens the one token, so the 11px link still reads.
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.logo-title-accent')).toHaveCSS('color', 'rgb(198, 40, 40)');
  await expect(page.locator('#help-more')).toHaveCSS('color', 'rgb(198, 40, 40)');

  // And the guide, a page of its own, wears the same red in the theme the person chose.
  await page.goto('help.html');
  await expect(page.locator('.guide-title')).toHaveCSS('color', 'rgb(198, 40, 40)');
});

// ── On a phone, where the header has only one row of room ─────────────────────

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the header fits, with the build under the name and no capture size repeated', async ({ page }) => {
    await boot(page).goto();

    // The build's version holds the line the "Screen · WebM" subtitle used to, and
    // goes to the project's own page.
    await expect(page.locator('.logo-sub')).toHaveCount(0);
    const ver = page.locator('#ver');
    await expect(ver).toBeVisible();
    await expect(ver).toHaveText(/^v\d+\.\d+\.\d+$/);
    await expect(ver).toHaveAttribute('href', 'https://github.com/acs/democlip');
    await expect(ver).toHaveAttribute('target', '_blank');
    const titleBox = await page.locator('.logo-title').boundingBox();
    const verBox = await ver.boundingBox();
    expect(verBox!.y).toBeGreaterThan(titleBox!.y);

    // The capture's size is the clip properties panel's, not the header's.
    await expect(page.locator('#res-badge')).toHaveCount(0);

    // The status is announced rather than drawn: no chip in the header, and the text
    // lives in the page's live region.
    await expect(page.locator('.status-chip')).toHaveCount(0);
    await expect(page.locator('.hdr #s-text')).toHaveCount(0);
    await expect(page.locator('.status-live')).toHaveAttribute('aria-live', 'polite');
    await expect(page.locator('#s-text')).toHaveText('Ready');

    // The header no longer overflows a 390px phone: the profile pill, its last control,
    // is wholly inside the window.
    const pill = await page.locator('#profile-btn').boundingBox();
    expect(pill).not.toBeNull();
    expect(pill!.x).toBeGreaterThanOrEqual(0);
    expect(pill!.x + pill!.width).toBeLessThanOrEqual(390);
  });
});

// ── On a phone held on its side, where the height is the scarce thing ─────────

test.describe('on a landscape phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('the preview keeps a floor and the clip controls stay inside it', async ({ page }) => {
    const app = boot(page);
    await app.goto();
    const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 1 });
    await app.seed(takes);
    await app.review();

    // The rows above and below are compacted rather than the picture being squeezed to a
    // sliver: at this height the preview is a picture, not a line. It used to come out
    // about 39px tall here.
    const preview = (await page.locator('.preview-wrap').boundingBox())!;
    expect(preview.height).toBeGreaterThanOrEqual(110);

    // The picture itself is not a sliver either.
    const canvas = (await page.locator('#preview').boundingBox())!;
    expect(canvas.height).toBeGreaterThanOrEqual(100);

    // The clip's settings and the annotate kinds are inside the picture's own band — hung
    // in the picture, they used to run down over the controls and the timeline.
    const corner = (await page.locator('.corner-actions').boundingBox())!;
    expect(corner.y + corner.height).toBeLessThanOrEqual(preview.y + preview.height + 1);

    // And every kind is still reachable, laid in one row rather than a clipped column.
    const rows = page.locator('.annotate-row');
    await expect(rows).toHaveCount(5);
    const boxes = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    expect(Math.max(...boxes) - Math.min(...boxes)).toBeLessThanOrEqual(1);
  });
});

// ── On a touch screen, where a finger is wider than a cursor ──────────────────

// A finger needs about 44px to land a press, and a control under that is a control a
// person cannot use on a phone. The cursor keeps the tighter layout; this is the coarse
// pointer's. The bar holds the transport, the readout and the actions once a clip exists,
// and the record sources are in the capture panel the record button opens — more than one
// phone row can hold — so it wraps to a second line rather than running off the window, and
// the height is what a thumb needs most.
//
// It runs in **Spanish**, because the bar is as wide as its widest label: New is *Nuevo*,
// about 14px wider, and a row sized against English alone wrapped here (a phone at 360px).
test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, locale: 'es-ES' });

  test('every control is a finger’s target, and the bar wraps rather than overflow', async ({ page }) => {
    // A phone has no getDisplayMedia, so the Screen source is hidden; and it has front and
    // back cameras, so the camera caret shows. The row is the seven controls a person sees,
    // and it is on that row this is measured.
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { value: undefined, configurable: true });
    });

    const app = boot(page);
    await app.goto();
    const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 4 });
    await app.seed(takes);
    await app.review();
    await page.evaluate(() => { (document.getElementById('cam-pick-btn') as HTMLElement).hidden = false; });

    // The header is one line on a narrow phone: the wordmark gives way to the mark alone, so
    // the four 44px controls sit beside it rather than wrapping the name onto a line of its
    // own. One 44px row is the whole of the header.
    await expect(page.locator('.logo-name')).toBeHidden();
    const header = (await page.locator('.hdr').boundingBox())!;
    expect(header.height).toBeLessThanOrEqual(50);

    const controls = [
      '#theme-btn', '#help-btn', '#project-btn', '#profile-btn',
      '#file-btn', '#btn-new', '#btn-exp', '#rec-btn',
      '#rew-btn', '#play-btn', '#props-btn', '#annotate-bar .annotate-row',
    ];
    for (const selector of controls) {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, selector).not.toBeNull();
      // The **height** is the floor a finger needs; the width is what the row can spare, down
      // to the icon's own — the row has to hold seven controls across a phone.
      expect(box!.width, `${selector} width`).toBeGreaterThanOrEqual(22);
      expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(44);
    }

    // The record sources live in the capture panel the record button opens. A phone has no
    // getDisplayMedia, so the Screen source is out of the panel; Webcam, Mic and the camera
    // caret are finger targets there too — the caret secondary to the button, so only its
    // height. The panel is closed again so the checks below read the bar itself.
    await app.sources();
    for (const selector of ['#webcam-btn', '#mic-btn']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.width, `${selector} width`).toBeGreaterThanOrEqual(22);
      expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(44);
    }
    const caret = (await page.locator('#cam-pick-btn').boundingBox())!;
    expect(caret).not.toBeNull();
    expect(caret.height).toBeGreaterThanOrEqual(44);
    await page.locator('#capture-close').click();

    // The bar wraps to a second line rather than crowding: two rows is as far as it goes
    // (sources · caret · mic · transport · readout, then the actions).
    const ctrl = (await page.locator('.ctrl').boundingBox())!;
    expect(ctrl.height).toBeLessThan(160);

    // And nothing runs off the window.
    const spill = await page.evaluate(() => {
      const vw = window.innerWidth;
      return [...document.querySelectorAll('.hdr *, .ctrl *')]
        .filter((el) => {
          const cs = getComputedStyle(el);
          return cs.display !== 'none' && cs.visibility !== 'hidden';
        })
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && (r.right > vw + 1 || r.left < -1)).length;
    });
    expect(spill).toBe(0);
  });

  // A phone on its side is short, which is no reason for a control to shrink: the rows are
  // compacted so 44px targets and the picture share the window, and the whole clip — its
  // timeline foot included — stays in it rather than scrolling away.
  test('a phone on its side keeps its targets, and the picture, in one window', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const app = boot(page);
    await app.goto();
    const takes = await makeTakes(page, { width: 1280, height: 720, seconds: 4 });
    await app.seed(takes);
    await app.review();

    for (const selector of ['#theme-btn', '#file-btn', '#btn-new', '#btn-exp', '#rec-btn', '#rew-btn', '#play-btn']) {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(44);
    }

    // The record sources are inside the capture panel now; the panel's own press would start
    // a take on a second press, so it is opened to check their targets and closed again.
    await app.sources();
    for (const selector of ['#webcam-btn', '#mic-btn']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(44);
    }
    await page.locator('#capture-close').click();

    // The picture is still a picture, and the timeline is wholly inside the window — the
    // scene scrolls only if it must, and here it must not.
    const preview = (await page.locator('.preview-wrap').boundingBox())!;
    expect(preview.height).toBeGreaterThanOrEqual(90);
    const scene = await page.evaluate(() => ({
      scroll: (document.querySelector('.scene') as HTMLElement).scrollHeight,
      vh: window.innerHeight,
    }));
    expect(scene.scroll).toBeLessThanOrEqual(scene.vh + 2);
  });
});

// ── Before a clip exists ──────────────────────────────────────────────────────

// The first screen is the only impression a new person gets, and it used to carry a void: the
// clip's room was hidden but still held its height, so the controls floated above about 145px of
// nothing, and the empty picture was a box stretched to the whole column rather than the shape
// the recording will be.
test('before a clip the clip’s room takes no room, and the empty picture is the picture’s shape', async ({ page }) => {
  await boot(page).goto();                       // idle: nothing has been captured

  // The bar is always here — it holds the record button — and only the clip's own room is
  // collapsed to nothing of its own, so the controls sit at the foot of the window rather than
  // above a reserved void.
  const clipRoom = (await page.locator('.tl-clip').boundingBox())!;
  expect(clipRoom.height).toBeLessThanOrEqual(1);
  const ctrl = (await page.locator('.ctrl').boundingBox())!;
  const vh = page.viewportSize()!.height;
  expect(ctrl.y + ctrl.height).toBeGreaterThan(vh - 30);

  // The empty picture is the box the canvas takes — the recording's own 16:9 — so it reads as
  // where the picture will be, not a stretched void.
  const overlay = (await page.locator('.idle-overlay').boundingBox())!;
  const canvas = (await page.locator('#preview').boundingBox())!;
  expect(Math.abs(overlay.width - canvas.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(overlay.height - canvas.height)).toBeLessThanOrEqual(2);
  expect(overlay.width / overlay.height).toBeCloseTo(16 / 9, 1);

  // And once there is a clip the clip's room comes back: the collapse belongs to the empty
  // state, not to the bar.
  const app = boot(page);
  await app.seed(await makeTakes(page, { width: 1280, height: 720, seconds: 4 }));
  await app.review();
  const shown = (await page.locator('.tl-clip').boundingBox())!;
  expect(shown.height).toBeGreaterThan(50);
});

// ── Where the annotate controls sit ───────────────────────────────────────────

// The annotate kinds and the clip's settings used to hang at the picture's top-right, over
// the picture: on a phone filming a portrait screen, and on a full-screen capture in a window
// the capture's own shape, they covered the picture's whole right band. They are placed in the
// room beside the picture now — a side, or the letterbox above or below it — and over the
// picture's own corner only when no side has room. A phone drops the words for the marks, so
// the column fits in the narrow margin a portrait picture leaves beside it.
test('the annotate controls sit in the room beside the picture, not over it', async ({ page }) => {
  const app = boot(page);
  await app.goto();

  // The area the controls and the picture share: the feature is that it is nothing.
  const overPicture = async (): Promise<number> => {
    const cv = (await page.locator('#preview').boundingBox())!;
    const corner = (await page.locator('.corner-actions').boundingBox())!;
    const overlapX = Math.max(0, Math.min(corner.x + corner.width, cv.x + cv.width) - Math.max(corner.x, cv.x));
    const overlapY = Math.max(0, Math.min(corner.y + corner.height, cv.y + cv.height) - Math.max(corner.y, cv.y));
    return Math.round(overlapX * overlapY);
  };

  // A full-screen capture (16:9) in a window the capture's own shape: with the column hung
  // at its corner it covered the picture's right band. It sits in the scene beside it now.
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.seed(await makeTakes(page, { width: 1280, height: 720, seconds: 3 }));
  await app.review();
  await expect(page.locator('#annotate-bar')).toHaveClass(/on/);
  await expect.poll(overPicture).toBe(0);

  // A phone filming a portrait screen: the picture reaches the side, so the controls go into
  // the narrow margin beside it, and the words give way to the marks to fit there.
  await page.setViewportSize({ width: 390, height: 844 });
  await app.seed(await makeTakes(page, { width: 390, height: 844, seconds: 3 }));
  await app.review();
  await expect(page.locator('#annotate-bar .annotate-lbl').first()).toBeHidden();
  await expect.poll(overPicture).toBe(0);
});
