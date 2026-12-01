// Projects, in a real browser.
//
// The rules live in node (`src/domain/project/*.test.ts`, `src/application/projects.test.ts`,
// `src/application/recordings.test.ts`). What a person must be able to see — an update that
// keeps the recording they had, a project that gathers recordings, the overview's counts, a
// reload that comes back to them, and a Delete that destroys a recording where it is while
// another project's is untouched — is here. The agent's path is the second check.

import { expect, test, type Page } from '@playwright/test';
import { boot } from '../helpers/app.js';
import { makeTakes } from '../fixtures/takes.js';
import { pageModule } from '../helpers/page-module.js';

const HOOKS = pageModule('e2e/support/app-hooks.ts');

const DEFAULT_NAME = 'Default';

/** Put a fixture take into the previous version's one-clip stores, and drop the new pointer. */
async function seedLegacyClip(page: Page, title: string): Promise<void> {
  await page.evaluate(async (name) => {
    const store = (window as unknown as { __e2eTakes?: Array<{ blob: Blob; seconds: number }> }).__e2eTakes ?? [];
    const take = store[0];
    if (!take) throw new Error('no fixture take');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const opened = indexedDB.open('democlip', 4);
      opened.onsuccess = () => resolve(opened.result);
      opened.onerror = () => reject(opened.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ['app', 'recordingMeta', 'recordingTakes', 'recordingImages', 'meta', 'takes'],
        'readwrite',
      );
      tx.objectStore('app').clear();
      tx.objectStore('recordingMeta').clear();
      tx.objectStore('recordingTakes').clear();
      tx.objectStore('recordingImages').clear();
      tx.objectStore('meta').put({
        version: 1,
        count: 1,
        cuts: [{ s: 0.1, e: 0.2 }],
        annotations: [],
        properties: { title: name },
        watermark: [],
        audio: false,
      }, 'current');
      tx.objectStore('takes').put({
        blob: take.blob,
        duration: take.seconds,
        picture: { width: 320, height: 180 },
        hasAudio: false,
      }, 0);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }, title);
}

async function openProjectMenu(page: Page): Promise<void> {
  await page.locator('#project-btn').click();
  await expect(page.locator('#project-menu')).toHaveClass(/on/);
}

async function openOverview(page: Page, projectName: string): Promise<void> {
  await openProjectMenu(page);
  const row = page.locator('#project-menu .project-row', { hasText: projectName });
  await row.locator('.profile-ico[data-act="overview"]').click();
  await expect(page.locator('#project-ov-bd')).toHaveClass(/on/);
}

async function createProject(page: Page, name: string, motivation: string, objectives: string): Promise<void> {
  await openProjectMenu(page);
  await page.locator('#project-menu .profile-new-btn').click();
  await expect(page.locator('#project-def-bd')).toHaveClass(/on/);
  const fields = page.locator('#project-def-rows .pdef-input');
  await fields.nth(0).fill(name);
  await fields.nth(1).fill(motivation);
  await fields.nth(2).fill(objectives);
  await page.locator('#project-def-done').click();
  await expect(page.locator('#project-def-bd')).not.toHaveClass(/on/);
  await expect(page.locator('#project-initials')).toHaveText(name.slice(0, 3));
}

test('an update keeps the recording, a project gathers new ones, and a Delete destroys one where it is', async ({ page }) => {
  const app = boot(page);

  // The overview's storage line reads the browser's own estimate. It is fixed here so the
  // figure is predictable — the real quota depends on the machine — and so both answers can
  // be seen: a reading, and a browser that will not give one.
  await page.addInitScript(() => {
    const w = window as unknown as { __e2eStorage?: { usage: number; quota: number } | null };
    w.__e2eStorage = { usage: 120_000_000, quota: 2_000_000_000 };
    Object.defineProperty(navigator.storage, 'estimate', {
      configurable: true,
      value: () => Promise.resolve(w.__e2eStorage ?? undefined),
    });
  });

  await app.goto();

  // Both toolbar pills carry an icon and the colour of the entry they open, so the two
  // are told apart before either is pressed — and each is a button from the palette: the
  // same surface and border family as the theme control, with the colour as ink.
  await expect(page.locator('#project-btn .pill-ico')).toBeVisible();
  await expect(page.locator('#profile-btn .pill-ico')).toBeVisible();
  const buttonSurface = await page.locator('#theme-btn').evaluate(button => getComputedStyle(button).backgroundColor);
  for (const pill of ['#project-btn', '#profile-btn']) {
    await expect(page.locator(pill)).toHaveClass(/wears-colour/);
    await expect(page.locator(pill)).toHaveCSS('background-color', buttonSurface);
    await expect(page.locator(pill)).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  }

  // One shape for every control: the app's rounded rectangle — the header's icon buttons,
  // the record sources, the transport and the toolbar's actions alike. The record button is
  // the one exception: its circle is the brand.
  for (const control of ['#theme-btn', '#help-btn', '#project-btn', '#profile-btn', '#screen-btn', '#play-btn', '#file-btn', '#btn-exp']) {
    await expect(page.locator(control)).toHaveCSS('border-radius', '9px');
  }
  await expect(page.locator('#rec-btn')).toHaveCSS('border-radius', '50%');

  // The previous version's clip: a real take, a title, and the old stores.
  await makeTakes(page, { width: 320, height: 180, seconds: 2 });
  await seedLegacyClip(page, 'Kept');
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');

  // The cut came back with it: two seconds of recording, a fifth of it removed.
  const kept = await page.evaluate(async (url) => {
    const { session } = await import(/* @vite-ignore */ url);
    return (session as { clip: { keptLength(): number } }).clip.keptLength();
  }, HOOKS);
  expect(kept).toBeCloseTo(1.8, 5);

  // It is in Default, and it is the session that came back — in progress, not lost.
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('#project-ov-progress')).toHaveText('0 of 1 finished');
  await expect(page.locator('.proj-row-title')).toHaveText(['Kept']);
  // The storage the app is using, read out under the counts.
  await expect(page.locator('#project-ov-storage')).toHaveText('Storage: using ~120 MB of ~2 GB');
  // A browser that will not say shows nothing rather than a wrong number.
  await page.evaluate(() => { (window as unknown as { __e2eStorage?: unknown }).__e2eStorage = null; });
  await page.locator('#project-ov-close').click();
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('#project-ov-storage')).toBeHidden();
  await page.locator('#project-ov-close').click();

  // End its session: the recording is finished, and the next draft is in the same project.
  await page.locator('#btn-new').click();
  await expect.poll(() => app.clipLength()).toBe(0);
  await expect(page.locator('#s-text')).toHaveText('Ready');

  await createProject(page, 'Launch', 'The launch needs one video.', 'Explain the feature');
  await expect(page.locator('#project-initials')).toHaveText('Lau');

  // A recording made in it belongs to it.
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 2 });
  await app.add(takes);
  await app.review();
  await page.locator('#btn-new').click();
  await expect.poll(() => app.clipLength()).toBe(0);
  await expect(page.locator('#s-text')).toHaveText('Ready');

  await openOverview(page, 'Launch');
  await expect(page.locator('#project-ov-desc')).toContainText('The launch needs one video.');
  await expect(page.locator('#project-ov-desc')).toContainText('Explain the feature');
  await expect(page.locator('#project-ov-progress')).toHaveText('1 of 1 finished');
  await expect(page.locator('#project-ov-stamp')).toHaveText('Every recording in this project is finished.');
  await page.locator('#project-ov-close').click();

  // A reload comes back to the project, and the recording is still there, finished.
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  await expect(page.locator('#project-initials')).toHaveText('Lau');
  await openOverview(page, 'Launch');
  await expect(page.locator('#project-ov-progress')).toHaveText('1 of 1 finished');

  // Move it out to Default from the row's own menu: it leaves Launch whole, and Default lists
  // it beside the recording it already had.
  await page.locator('.proj-row').first().locator('.proj-row-move').selectOption({ label: DEFAULT_NAME });
  await expect(page.locator('#project-ov-progress')).toHaveText('No recordings yet.');
  await page.locator('#project-ov-close').click();

  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('.proj-row-title')).toHaveCount(2);
  await expect(page.locator('.proj-row-title', { hasText: 'Kept' })).toHaveCount(1);
  // The moved one has no title, so it is listed under the project it now lives in.
  await expect(page.locator('.proj-row-title', { hasText: 'Default ·' })).toHaveCount(1);

  // Move it back to Launch: a move the other way leaves Default's own recording alone.
  await page.locator('.proj-row').filter({ hasNotText: 'Kept' }).locator('.proj-row-move').selectOption({ label: 'Launch' });
  await expect(page.locator('.proj-row-title')).toHaveText(['Kept']);
  await page.locator('#project-ov-close').click();

  await openOverview(page, 'Launch');
  await expect(page.locator('#project-ov-progress')).toHaveText('1 of 1 finished');

  // Delete it where it is: the app's own confirmation names it — not the browser's dialog,
  // which an agent-driven window dismisses before a person can answer — and cancelling leaves
  // it alone. Confirming destroys it in place (no move to Default first), so Launch goes back
  // to empty.
  const remove = page.locator('.proj-row').first().locator('.proj-btn', { hasText: 'Delete' });
  await remove.click();
  await expect(page.locator('#confirm')).toHaveClass(/on/);
  await page.locator('#confirm-cancel').click();
  await expect(page.locator('#confirm')).not.toHaveClass(/on/);
  await expect(page.locator('#project-ov-progress')).toHaveText('1 of 1 finished');

  await remove.click();
  await expect(page.locator('#confirm')).toHaveClass(/on/);
  await expect(page.locator('#confirm-message')).toContainText('destroyed');
  await expect(page.locator('#confirm-ok')).toHaveText('Delete');
  await page.locator('#confirm-ok').click();
  await expect(page.locator('#confirm')).not.toHaveClass(/on/);
  await expect(page.locator('#project-ov-progress')).toHaveText('No recordings yet.');
  await page.locator('#project-ov-close').click();

  // Deleting in Launch destroyed nothing else: Default's own recording is untouched.
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('.proj-row-title')).toHaveText(['Kept']);
});interface SurfaceWindow {
  democlip?: Record<string, unknown>;
}

/** Reach the automation surface in the page and call one of its operations. */
async function call<T>(page: Page, path: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ({ path, args }) => {
      const surface = (globalThis as unknown as SurfaceWindow).democlip;
      if (!surface) throw new Error('the page has no automation surface');
      const parts = path.split('.');
      let owner: unknown = surface;
      for (const part of parts.slice(0, -1)) owner = (owner as Record<string, unknown> | undefined)?.[part];
      const value = (owner as Record<string, unknown> | undefined)?.[parts[parts.length - 1]];
      if (typeof value !== 'function') throw new Error(`the app offers no ${path}`);
      return (value as (...a: unknown[]) => unknown).apply(owner, args) as unknown;
    },
    { path, args },
  ) as Promise<T>;
}

test('the agent organises projects, and the person’s window follows', async ({ page }) => {
  const app = boot(page);
  await app.gotoAgent();

  const created = await call<{ ok: boolean; id: string; current: boolean }>(page, 'projects.create', {
    name: 'Agent launch',
    motivation: 'From the chat',
    objectives: 'Show the feature',
  });
  expect(created.ok).toBe(true);
  expect(created.current).toBe(true);
  // The person's pill follows without a reload.
  await expect(page.locator('#project-initials')).toHaveText('Age');

  // A recording made while it is current belongs to it.
  const takes = await makeTakes(page, { width: 320, height: 180, seconds: 1 });
  await app.add(takes);
  await app.review();
  await page.locator('#btn-new').click();
  await expect.poll(() => app.clipLength()).toBe(0);
  await expect(page.locator('#s-text')).toHaveText('Ready');

  const read = await call<{
    ok: boolean;
    recordings: Array<{ id: string; state: string }>;
    progress: { total: number; finished: number; inProgress: number };
  }>(page, 'projects.read', created.id);
  expect(read.ok).toBe(true);
  expect(read.recordings).toHaveLength(1);
  expect(read.recordings[0]!.state).toBe('finished');
  expect(read.progress).toEqual({ total: 1, finished: 1, inProgress: 0 });

  // Move it to Default: removing it from the project, still whole.
  const moved = await call<{ ok: boolean }>(page, 'projects.move', read.recordings[0]!.id, 'default');
  expect(moved.ok).toBe(true);

  await openOverview(page, 'Agent launch');
  await expect(page.locator('#project-ov-progress')).toHaveText('No recordings yet.');
  await page.locator('#project-ov-close').click();
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('.proj-row-title')).toHaveCount(1);

  // The surface has no deletion and no project removal: the tool list is the boundary.
  const keys = await page.evaluate(() => {
    const projects = (globalThis as unknown as SurfaceWindow).democlip?.projects as Record<string, unknown> | undefined;
    return projects ? Object.keys(projects) : [];
  });
  expect(keys).not.toContain('delete');
  expect(keys).not.toContain('remove');
});

// The sample the app preloads: on a page that asks (`?sample=1`, since a dev build does not
// preload on its own), a fresh DemoClip **opens on** the Graditone recording — the review is
// up with the clip loaded, no import step. The real file is fetched from the app's own
// `web/public/samples/` and run through the app's own import — nothing stands in for it.
test('a page that asks opens on the sample clip, and New keeps it in Default', async ({ page }) => {
  const app = boot(page);
  await page.goto('/?sample=1');
  await expect(page.locator('#s-text')).toHaveText(/^(Ready|Listo)$/);

  // It opens directly: the review is up, with the clip and its picture.
  await expect(page.locator('#play-btn')).toBeVisible();
  await expect(page.locator('#thumbs canvas').first()).toBeVisible();
  await expect.poll(() => app.clipLength()).toBeGreaterThan(20);

  // It is the Default project's recording — in progress, because the app is on it.
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('.proj-row-title')).toHaveText(['Play a score — raw']);
  await expect(page.locator('#project-ov-progress')).toHaveText('0 of 1 finished');
  await page.locator('#project-ov-close').click();

  // New finishes it: the clip clears for a fresh draft, and the sample stays in Default.
  await page.locator('#btn-new').click();
  await expect.poll(() => app.clipLength()).toBe(0);
  await openOverview(page, DEFAULT_NAME);
  await expect(page.locator('#project-ov-progress')).toHaveText('1 of 1 finished');
});
