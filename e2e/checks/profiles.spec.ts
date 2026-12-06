// Configuration profiles, in a real browser.
//
// The rules live in node (`src/domain/profile/*.test.ts`, `src/application/profiles.test.ts`,
// `src/ui/profile/apply.test.ts`, `profile-menu.test.ts`). What a person must be able to
// see — the pill at the right-most end of the toolbar, the selector, a profile's own config
// sheet, an item a profile fixes being applied and **not changeable**, a free item staying
// the person's, a profile kept across a reload, and a logo a profile fixes **drawn** into
// the encoded file — is here.
//
// The active profile is frozen once the clip holds a take (`profile-flow.ts` `locked()`), so
// a page can only ever show one profile in force: the checks below each start a fresh session
// (`#btn-new`) where the story needs another.

import { expect, test, type Page } from '@playwright/test';
import { boot } from '../helpers/app.js';
import { makeTakes } from '../fixtures/takes.js';
import { exportFile, frameCounts, frameDiff, loudnessOf, probeFile } from '../helpers/exports.js';
import { pageModule } from '../helpers/page-module.js';

const HOOKS = pageModule('e2e/support/app-hooks.ts');

const KEY = 'democlip_profiles';
const PROJECTS_KEY = 'democlip_projects';

/**
 * The band of the card the logo is drawn in: the top of the picture, above the words. The box
 * itself is `LOGO_BOX` in `src/ui/exporting/intro-text.ts`, inside this band — the check is that
 * the mark is drawn at the head of the card, not that it lands on a particular pixel.
 */
const LOGO_BAND = { x: 0.2, y: 0.03, width: 0.6, height: 0.3 };

/** The band the watermark is drawn in: the top-right corner of the picture. */
const WATERMARK_BAND = { x: 0.78, y: 0, width: 0.22, height: 0.25 };

/** A written book whose DemoClipTV profile fixes the given items. */
const book = (controls: Record<string, string>) => ({
  version: 2,
  activeId: 'tv',
  profiles: [
    { id: 'default', name: 'Empty', controls: {} },
    { id: 'tv', name: 'DemoClipTV', controls },
  ],
});

interface Book { activeId: string; profiles: Array<{ name: string; controls: Record<string, string> }> }

const writeBook = (page: Page, state: unknown): Promise<void> =>
  page.evaluate(async ([key, value, projectsKey, profileId]) => {
    localStorage.setItem(key, JSON.stringify(value));
    // The project the app is in carries the profile its recordings start under; the checks
    // write the book before the first draft so a clip is made under that profile.
    const stored = JSON.parse(localStorage.getItem(projectsKey) ?? 'null') as
      { version: number; currentId: string; projects: Array<Record<string, unknown>> } | null;
    const projects = stored?.projects ?? [];
    const at = projects.findIndex(project => project.id === 'default');
    const next = { id: 'default', name: 'Empty', motivation: '', objectives: '', defaultProfileId: profileId };
    if (at >= 0) projects[at] = next;
    else projects.unshift(next);
    localStorage.setItem(projectsKey, JSON.stringify({
      version: 1,
      currentId: stored?.currentId ?? 'default',
      projects,
    }));
    // A written book is the state before the app ran: there is no open draft holding an
    // older profile, so the next start takes the Default project's default.
    await new Promise<void>(resolve => {
      const opened = indexedDB.open('democlip');
      opened.onsuccess = () => {
        const db = opened.result;
        if (!db.objectStoreNames.contains('app')) { resolve(); return; }
        const tx = db.transaction('app', 'readwrite');
        tx.objectStore('app').delete('current');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      opened.onerror = () => resolve();
    });
  }, [KEY, state, PROJECTS_KEY, (state as { activeId: string }).activeId]);

const readBook = (page: Page): Promise<Book | null> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY);

/** Make a profile through the selector, the way a person does. Leaves the selector open. */
async function createProfile(page: Page, name: string): Promise<void> {
  await page.locator('.profile-new-btn').click();
  await page.locator('.profile-new-input').fill(name);
  await page.locator('.profile-new-add').click();
}

/** Fix an item in a profile's own config sheet: the pencil mark, then a choice. */
async function defineIn(page: Page, name: string, item: string, choice: 'free' | 'on' | 'off'): Promise<void> {
  const row = page.locator('.profile-row', { has: page.locator('.profile-name', { hasText: name }) });
  await row.locator('.profile-ico[data-act="define"]').click();
  await expect(page.locator('#profile-def-bd')).toHaveClass(/on/);
  const value = choice === 'free' ? 'free' : choice === 'on' ? 'true' : '';
  await page.locator(`.pdef-row[data-id="${item}"] .pdef-opt[data-value="${value}"]`).click();
  await page.locator('#profile-def-done').click();
  await expect(page.locator('#profile-def-bd')).not.toHaveClass(/on/);
}

/** Set the clip's own logo, and wait for the watermark to follow it — present when the app serves the mark, absent when it does not. */
async function setLogo(page: Page, name: string, wears = true): Promise<void> {
  await page.evaluate(async ([url, value]) => {
    const { session } = await import(/* @vite-ignore */ url);
    session.clip.setProperty('logo', value as string);
  }, [HOOKS, name] as [string, string]);
  await expect.poll(async () => page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    return session.clip.watermarks().some((one: { kind: string }) => one.kind === 'image');
  }, HOOKS)).toBe(wears);
}

// ── An item a profile fixes is applied and is not the person's to change ─────────────

test('an item a profile fixes is applied and locked — on or off — and refused to an agent', async ({ page }) => {
  const app = boot(page);
  await app.gotoAgent();
  // A switch and a **value** — the size the file is written at — so both kinds a sheet draws are
  // exercised by the one profile.
  await writeBook(page, book({ addToExport: 'true', exportResolution: '1080' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');

  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();

  // The value is the profile's, the row wears a lock whose tooltip says whose it is, and
  // there is no control to change it. The value reads as what it means, not as the string
  // it is kept as.
  await page.locator('#props-btn').click();
  await expect(page.locator('#clip-prop-menu .prop-row[data-id="addToExport"] .prop-lock')).toHaveAttribute('title', 'Set by DemoClipTV');
  // The fixed row has no control of its own — the free ones still do, so the check is scoped
  // to the row the profile fixes rather than to the whole panel.
  await expect(page.locator('#clip-prop-menu .prop-row[data-id="addToExport"] input.prop-check')).toHaveCount(0);
  await expect(page.locator('#clip-prop-menu .prop-value').first()).toHaveText('On');
  // The value item: the level it fixes, its own lock, and no list to change it — the free rows
  // still carry their controls, so the check is scoped to the row the profile fixes.
  const sizeRow = page.locator('#clip-prop-menu .prop-row[data-id="exportResolution"]');
  // The export size rides with the resolution, here in a profile's sheet as in the clip's panel.
  await expect(sizeRow.locator('.prop-value')).toHaveText(/^1080p · \d+\.\dMB$/);
  await expect(sizeRow.locator('.prop-lock')).toHaveAttribute('title', 'Set by DemoClipTV');
  await expect(sizeRow.locator('select')).toHaveCount(0);
  await page.locator('#props-btn').click();

  // And the export takes the card the profile fixed on — 1 s of clip, and a 2 s card at its head —
  // and is written at the size it fixed, 1080p, from a take of 640x360: the resolution, not the
  // clip size, is what the file comes out at.
  const bytes = await exportFile(page, '#exp-webm');
  const file = await probeFile(page, bytes, 'video/webm');
  expect(file.duration).toBeGreaterThan(2.5);
  expect({ width: file.width, height: file.height }).toEqual({ width: 1920, height: 1080 });

  // An agent reads it as fixed, and is refused it with the reason.
  const described = await page.evaluate(() => {
    const surface = (globalThis as { democlip?: { describe(): { properties: Array<{ id: string; readOnly: boolean }> } } }).democlip;
    return surface?.describe().properties.find(property => property.id === 'addToExport');
  });
  expect(described?.readOnly).toBe(true);
  const sizeFixed = await page.evaluate(() => {
    const surface = (globalThis as { democlip?: { describe(): { properties: Array<{ id: string; readOnly: boolean }> } } }).democlip;
    return surface?.describe().properties.find(property => property.id === 'exportResolution');
  });
  expect(sizeFixed?.readOnly).toBe(true);
  const refused = await page.evaluate(() => {
    const surface = (globalThis as { democlip?: { edit: { setClipProperty(p: string, v: string): unknown } } }).democlip;
    return surface?.edit.setClipProperty('addToExport', '');
  });
  expect(refused).toMatchObject({ ok: false });
  expect((refused as { reason: string }).reason).toMatch(/DemoClipTV fixes add to video/);
  const refusedSize = await page.evaluate(() => {
    const surface = (globalThis as { democlip?: { edit: { setClipProperty(p: string, v: string): unknown } } }).democlip;
    return surface?.edit.setClipProperty('exportResolution', '720');
  });
  expect(refusedSize).toMatchObject({ ok: false });
  expect((refusedSize as { reason: string }).reason).toMatch(/DemoClipTV fixes export resolution/);

  // A fresh session: the same profile fixing a switch **off** is a fixed off, not the
  // person's to move — the value it holds, and the lock that says so. The card is fixed off
  // here, and the boost too: the boost's row is no longer drawn in the panel, but the profile
  // still fixes it, and that reaches the file — the sound is the recording's own, far below
  // the target the app would otherwise have brought it to.
  await page.locator('#btn-new').click();
  await expect(page.locator('#btn-new')).toBeHidden();
  await writeBook(page, book({ addToExport: '', soundBoost: '' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  const second = await makeTakes(page, { width: 640, height: 360, seconds: 1, hasAudio: true, level: 0.05 });
  await app.add(second);
  await app.review();
  await page.locator('#props-btn').click();
  // The card is fixed, and it is the only fixed item the panel still draws: the boost is fixed
  // off too, and reaches the file below, but the panel no longer draws its row.
  await expect(page.locator('#clip-prop-menu .prop-lock')).toHaveCount(1);
  await expect(page.locator('#clip-prop-menu input.prop-check')).toHaveCount(0);
  await expect(page.locator('#clip-prop-menu .prop-row[data-id="addToExport"] .prop-value')).toHaveText('Off');
  await page.locator('#props-btn').click();
  const recorded = await loudnessOf(page, await exportFile(page, '#exp-webm'));
  expect(recorded.lufs).toBeLessThan(-20);
});

// ── An annotation colour a profile fixes ─────────────────────────────────────────────

test('an annotation colour a profile fixes is the colour a new arrow and text are made in', async ({ page }) => {
  const app = boot(page);
  await app.gotoAgent();
  // A colour the app's own palette holds but the app's default does not use, so a check that
  // ignored the profile's value could not pass for this.
  await writeBook(page, book({ annotationColour: '#3182ce' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');

  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();

  // The panel shows the profile's colour by the name the list gives it, with the lock that
  // says whose it is, and nothing to press.
  await page.locator('#props-btn').click();
  const row = page.locator('#clip-prop-menu .prop-row[data-id="annotationColour"]');
  await expect(row.locator('.prop-value')).toHaveText('Blue');
  await expect(row.locator('.colour-swatch')).toHaveCSS('background-color', 'rgb(49, 130, 206)');
  await expect(row.locator('.prop-lock')).toHaveAttribute('title', 'Set by DemoClipTV');
  await expect(row.locator('input, select')).toHaveCount(0);
  await page.locator('#props-btn').click();

  // A new arrow and a new text, made through the surface — the same clip property the whole
  // app reads, so the colour under the profile is the one both kinds are made in.
  const made = await page.evaluate(async () => {
    const surface = (globalThis as {
      democlip?: { edit: { annotate(kind: string, params: Record<string, unknown>): Promise<{ ok: boolean; id?: string }> } };
    }).democlip;
    if (!surface) return null;
    const span = { s: 0.1, e: 0.9 };
    const arrow = await surface.edit.annotate('arrow', { span, from: { x: 0.3, y: 0.4 }, to: { x: 0.7, y: 0.6 } });
    const text = await surface.edit.annotate('text', { span, text: 'Hello' });
    return { arrow, text };
  });
  expect(made?.arrow.ok).toBe(true);
  expect(made?.text.ok).toBe(true);

  const colours = await page.evaluate(() => {
    const surface = (globalThis as {
      democlip?: { describe(): { annotations: Array<{ kind: string; properties: Array<{ id: string; value: string }> }> } };
    }).democlip;
    return surface?.describe().annotations.map(annotation => ({
      kind: annotation.kind,
      colour: annotation.properties.find(property => property.id === 'colour')?.value,
    }));
  });
  expect(colours).toEqual([
    { kind: 'arrow', colour: '#3182ce' },
    { kind: 'text', colour: '#3182ce' },
  ]);
});

// ── The selector, the config sheet, and the book outliving the app ───────────────────

test('a profile is made in the selector, defined in its own sheet, chosen, kept and let go', async ({ page }) => {
  const app = boot(page);
  await app.goto();

  await page.locator('#profile-btn').click();
  await createProfile(page, 'DemoClipTV');
  const row = page.locator('.profile-row:not([data-id="default"])');
  await expect(row).toHaveCount(1);
  // Nothing in the selector defines or shows config.
  await expect(page.locator('#profile-menu .pdef-row')).toHaveCount(0);
  await expect(page.locator('#profile-menu .profile-setting')).toHaveCount(0);
  // Two marks on a profile of the person's own: the pencil, which opens it, and the bin. Its
  // **name** is set in the profile's own dialog, so nothing here renames it.
  await expect(row.locator('.profile-ico')).toHaveCount(2);
  await expect(row.locator('.profile-ico[data-act="rename"]')).toHaveCount(0);
  await defineIn(page, 'DemoClipTV', 'addToExport', 'on');

  // And a colour, from the sheet's own drop-down — **Not fixed** leads, then the palette, each
  // entry the colour itself beside its name.
  await row.locator('.profile-ico[data-act="define"]').click();
  // The sheet has one way out, **Done**: no × in its corner.
  await expect(page.locator('#profile-def-close')).toHaveCount(0);
  const colour = page.locator('.pdef-row[data-id="annotationColour"] .colour-select-face');
  await expect(colour.locator('.colour-select-name')).toHaveText('Not fixed');
  await colour.click();
  const palette = page.locator('.colour-select-list .colour-select-opt');
  await expect(palette).toHaveText(['Not fixed', 'Red', 'Orange', 'White', 'Yellow', 'Green', 'Blue', 'Black']);
  await expect(page.locator('.colour-select-list .colour-select-opt[data-value="#ff6c23"] .colour-swatch'))
    .toHaveCSS('background-color', 'rgb(255, 108, 35)');
  await page.locator('.colour-select-list .colour-select-opt[data-value="#ff6c23"]').click();
  await expect(colour.locator('.colour-select-name')).toHaveText('Orange');
  await page.locator('#profile-def-done').click();

  // The profile's badge in the list wears that colour, with the ink that reads on it.
  const badge = row.locator('.profile-avatar');
  await expect(badge).toHaveCSS('background-color', 'rgb(255, 108, 35)');
  await expect(badge).toHaveCSS('color', 'rgb(8, 9, 26)');

  // Choose it: the clip is made under it, and the toolbar pill wears the colour as ink,
  // on the same control surface as every other button — never as a filled badge.
  await row.locator('.profile-pick').click();
  await expect(page.locator('#profile-initials')).toHaveText('Dem');
  const pill = page.locator('#profile-btn');
  const buttonSurface = await page.locator('#theme-btn').evaluate(button => getComputedStyle(button).backgroundColor);
  await expect(pill).toHaveCSS('background-color', buttonSurface);
  await expect(pill).toHaveCSS('color', 'rgb(255, 108, 35)');
  await expect(pill).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');

  // A reload finds it whole — the profile, what it controls, and that it is the one in use.
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  await expect(page.locator('#profile-initials')).toHaveText('Dem');
  // The pill's ink comes from the kept profile, not from having watched it being set.
  await expect(pill).toHaveCSS('color', 'rgb(255, 108, 35)');
  await expect(pill).toHaveCSS('background-color', buttonSurface);
  const saved = await readBook(page);
  expect(saved?.activeId).not.toBe('default');
  expect(saved?.profiles.find(profile => profile.name === 'DemoClipTV')?.controls).toEqual({
    addToExport: 'true',
    annotationColour: '#ff6c23',
  });

  // The built-in default offers no pencil mark and no bin.
  await page.locator('#profile-btn').click();
  await expect(page.locator('.profile-row[data-id="default"] .profile-ico')).toHaveCount(0);

  // Its name is set in its own dialog — the same dialog that holds what it controls — and the
  // list behind it follows.
  await page.locator('.profile-row.active .profile-ico[data-act="define"]').click();
  await expect(page.locator('#profile-def-bd')).toHaveClass(/on/);
  const name = page.locator('.pdef-who input');
  await expect(name).toHaveValue('DemoClipTV');
  await name.fill('GraditoneTV');
  await name.press('Tab');
  await page.locator('#profile-def-done').click();
  await expect(page.locator('#profile-def-bd')).not.toHaveClass(/on/);
  await expect(page.locator('.profile-row.active .profile-name')).toHaveText('GraditoneTV');

  // Let it go: the active profile becomes the default.
  await page.locator('.profile-row.active .profile-ico[data-act="remove"]').click();
  await expect(page.locator('.profile-row.active')).toHaveAttribute('data-id', 'default');
  await expect(page.locator('.profile-row')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#profile-initials')).toHaveText('Emp');
  // The default fixes no colour, so the pill wears the built-in profile's own tone —
  // not the orange the removed profile fixed.
  await expect(page.locator('#profile-btn')).toHaveClass(/wears-colour/);
  await expect(page.locator('#profile-btn')).not.toHaveCSS('color', 'rgb(255, 108, 35)');
  expect((await readBook(page))?.activeId).toBe('default');

  // The item is the person's again: the value the profile left is still there and it moves.
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();
  await page.locator('#props-btn').click();
  await expect(page.locator('#clip-prop-menu .prop-lock')).toHaveCount(0);
  // The colour the profile fixed is still the clip's, now the person's to move, and the row reads
  // it as the colour itself beside its name.
  await expect(page.locator('#clip-prop-menu .prop-row[data-id="annotationColour"] .colour-select-name')).toHaveText('Orange');
  const card = page.locator('#clip-prop-menu .prop-row[data-id="addToExport"] input.prop-check');
  await expect(card).toBeChecked();
  await card.uncheck();
  await expect(card).not.toBeChecked();
  // With nothing on the card the switch is disabled — a title is what it is waiting for.
  await expect(card).toBeDisabled();
  await page.locator('#clip-prop-menu .prop-row[data-id="title"] input').fill('A short demo');
  await page.locator('#clip-prop-menu .prop-row[data-id="title"] input').press('Enter');
  await expect(card).toBeEnabled();
  await page.locator('#props-btn').click();

  // The choice is fixed once the session has begun to capture: another profile's pick is
  // refused, the active one's stands, and the reason is shown.
  await page.locator('#profile-btn').click();
  await createProfile(page, 'Later');
  await expect(page.locator('.profile-row:not(.active) .profile-pick')).toBeDisabled();
  await expect(page.locator('.profile-row.active .profile-pick')).toBeEnabled();
  await expect(page.locator('.profile-lock')).toBeVisible();
});

// ── A logo a profile fixes is drawn into the file ────────────────────────────────────

test('a logo a profile fixes is drawn only with the switch, and is not the person’s to change', async ({ page }) => {
  const app = boot(page);
  await app.goto();

  // A logo is defined in the profile's own sheet — but the profile fixes the logo **alone**, the
  // switch off — and nothing of it reaches the video: the mark, like the card, is gated by
  // **add to video**.
  await page.locator('#profile-btn').click();
  await createProfile(page, 'SheetTV');
  const made = page.locator('.profile-row', { has: page.locator('.profile-name', { hasText: 'SheetTV' }) });
  await made.locator('.profile-ico[data-act="define"]').click();
  await expect(page.locator('#profile-def-bd')).toHaveClass(/on/);
  // A switch is three ways — Free, On, Off — and an item the app has a list for is that list,
  // with **Not fixed** above it, which is where a profile starts.
  await expect(page.locator('.pdef-row[data-id="addToExport"] .pdef-opt')).toHaveCount(3);
  const list = page.locator('.pdef-row[data-id="logo"] select');
  await expect(list.locator('option')).toHaveText(['Not fixed', 'None', 'DemoClip', 'Graditone']);
  await expect(list.locator('option:checked')).toHaveText('Not fixed');
  await list.selectOption('democlip');
  await expect(list.locator('option:checked')).toHaveText('DemoClip');
  await page.locator('#profile-def-done').click();
  await made.locator('.profile-pick').click();

  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();
  const gated = await frameCounts(page, await exportFile(page, '#exp-webm'), 'video/webm', 0.5, LOGO_BAND);
  expect(gated.light).toBeLessThan(30);           // the logo alone draws nothing
  expect(gated.painted).toBeGreaterThan(5000);    // the picture is there; only the mark is not

  // A book that fixes the logo **and** the card, so the mark sits on the card's head: the
  // value shown as the mark is called, the lock naming the profile, and no control.
  await page.locator('#btn-new').click();
  await expect(page.locator('#btn-new')).toBeHidden();
  await writeBook(page, book({ addToExport: 'true', logo: 'democlip' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  const more = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(more);
  await app.review();

  await page.locator('#props-btn').click();
  const row = page.locator('#clip-prop-menu .prop-row[data-id="logo"]');
  await expect(row.locator('.prop-value')).toHaveText('DemoClip');
  await expect(row.locator('.prop-lock')).toHaveAttribute('title', 'Set by DemoClipTV');
  await expect(row.locator('input, select')).toHaveCount(0);
  await page.locator('#props-btn').click();

  // The mark the app ships is drawn where the card puts a logo — over a picture that is
  // itself there, so a blank frame cannot pass for this.
  const box = await frameCounts(page, await exportFile(page, '#exp-webm'), 'video/webm', 0.5, LOGO_BAND);
  expect(box.light).toBeGreaterThan(500);
  expect(box.painted).toBeGreaterThan(5000);

  // A card with no logo puts nothing there: the same card, the same clip, one thing different.
  await page.locator('#btn-new').click();
  await expect(page.locator('#btn-new')).toBeHidden();
  await writeBook(page, book({ addToExport: 'true' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  const plain = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(plain);
  await app.review();
  const bare = await frameCounts(page, await exportFile(page, '#exp-webm'), 'video/webm', 0.5, LOGO_BAND);
  expect(bare.light).toBeLessThan(30);
  expect(bare.painted).toBeGreaterThan(5000);    // the picture is there; only the mark is not
});

// ── The mark itself, and where the app is served from ────────────────────────────────

test('every mark the app ships draws on the card, and a name it does not serve draws nothing', async ({ page }) => {
  const app = boot(page);
  await app.goto();

  // A profile that fixes only the card, so the clip's own logo stays the person's to set.
  await writeBook(page, book({ addToExport: 'true' }));
  await page.reload();
  await expect(page.locator('#s-text')).toHaveText('Ready');
  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();

  // The card with no mark on it: the frame everything below is held against.
  const bare = await exportFile(page, '#exp-webm');

  // Each mark the app lists, drawn — which is also what proves the file behind the name is
  // really served: a name with no picture behind it would leave the band as it was.
  for (const name of ['democlip', 'graditone']) {
    await setLogo(page, name);
    const marked = await exportFile(page, '#exp-webm');
    expect(await frameDiff(page, bare, marked, 'video/webm', 0.5, LOGO_BAND), `${name} is not on the card`)
      .toBeGreaterThan(2000);
  }
  // A name the app does not serve: nothing is drawn, and the export is not held up by it.
  await setLogo(page, 'nope', false);
  expect(await frameDiff(page, bare, await exportFile(page, '#exp-webm'), 'video/webm', 0.5, LOGO_BAND))
    .toBeLessThan(50);

  // And served under a **subpath** — the shape a GitHub Pages project page has — the mark
  // still draws from beside the app, not from the domain root, where the file is not.
  await serveUnderSubpath(page);
  await page.goto('/democlip/');
  await expect(page.locator('#s-text')).toHaveText('Ready');
  const under = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(under);
  await app.review();
  const plain = await exportFile(page, '#exp-webm');
  await setLogo(page, 'graditone');
  const marked = await exportFile(page, '#exp-webm');
  expect(await frameDiff(page, plain, marked, 'video/webm', 2.5, WATERMARK_BAND)).toBeGreaterThan(200);
});

/**
 * Serve the app under a subpath, with the **domain root not the app** — the shape a GitHub
 * Pages project page has. A file asked for under the subpath is passed on to the app's own
 * folder; one asked for at the domain root is refused, which is what the deployment does. The
 * dev server mounts the app at the root, so this stands in for the subpath.
 */
async function serveUnderSubpath(page: Page): Promise<void> {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/democlip/logos/')) {
      url.pathname = url.pathname.slice('/democlip'.length);
      return route.continue({ url: url.href });
    }
    if (url.pathname.startsWith('/logos/')) {
      return route.fulfill({ status: 404, body: 'not here' });
    }
    return route.continue();
  });
}

// ── On a phone, where the name field's keyboard takes the viewport ─────────────

test.describe('on a phone', () => {
  test.use({ viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true });

  test('the new-profile field stays open when the keyboard takes the viewport', async ({ page }) => {
    const app = boot(page);
    await app.goto();

    // New Profile turns the foot into a name field, and focuses it — which, on a phone,
    // raises the keyboard.
    await page.locator('#profile-btn').tap();
    const menu = page.locator('#profile-menu');
    const field = menu.locator('.profile-new-input');
    await page.locator('.profile-new-btn').tap();
    await expect(field).toBeFocused();

    // The keyboard shrinks the visible viewport — the change that used to close the menu
    // and leave the person with a keyboard and no field to type into.
    await page.setViewportSize({ width: 430, height: 400 });
    // Let the browser deliver the resize before asking, so the assertion sees what the
    // person would rather than the moment before the app has answered it.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(menu).toHaveClass(/on/);
    await expect(field).toBeFocused();

    // It sits inside what can be seen…
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(8);
    expect(box!.y + box!.height).toBeLessThanOrEqual(392.5);

    // …and the name can still be typed and the profile made.
    await field.fill('DemoClipTV');
    await page.locator('.profile-new-add').tap();
    await expect(page.locator('.profile-row:not([data-id="default"]) .profile-name')).toHaveText('DemoClipTV');
  });
});

// ── An agent makes a profile, and brands a project with it ──────────────────────────

test('an agent makes a profile that fixes the branding, and names it a project’s default', async ({ page }) => {
  const app = boot(page);
  await app.gotoAgent();
  await expect(page.locator('#s-text')).toHaveText('Ready');

  // A profile that fixes the clip's own **logo** and annotation **colour** — the branding a
  // Graditone project's profile carries, so a series of videos wears one brand. The title and
  // the description are the clip's own **free** words, not preloaded by the app, so they are
  // left to each clip (a declaration for them is kept, never applied — `clip-properties.ts`).
  const made = await page.evaluate(async () => {
    const surface = (globalThis as unknown as {
      democlip: { profiles: { create(input: unknown): Promise<{ ok: boolean; profile?: { id: string; controls: Record<string, string> } }> } };
    }).democlip;
    return surface.profiles.create({
      name: 'Graditone',
      controls: {
        logo: 'graditone',
        annotationColour: '#ff6c23',
      },
    });
  });
  expect(made.ok).toBe(true);
  expect(made.profile!.controls).toEqual({ logo: 'graditone', annotationColour: '#ff6c23' });

  // It is in the book beside the built-in Empty.
  const listed = await page.evaluate(() => {
    const surface = (globalThis as unknown as {
      democlip: { profiles: { list(): { ok: boolean; profiles: Array<{ name: string }> } } };
    }).democlip;
    return surface.profiles.list();
  });
  expect(listed.profiles.map(one => one.name)).toEqual(['Empty', 'Graditone']);

  // A project names it as its default, and a recording made in that project is made under it.
  await page.evaluate(async (profileId) => {
    const surface = (globalThis as unknown as {
      democlip: {
        projects: {
          create(input: unknown): Promise<{ ok: boolean; id: string }>;
          edit(id: string, input: unknown): Promise<unknown>;
        };
      };
    }).democlip;
    const project = await surface.projects.create({ name: 'Graditone' });
    await surface.projects.edit(project.id, { defaultProfile: profileId });
  }, made.profile!.id);

  const takes = await makeTakes(page, { width: 640, height: 360, seconds: 1 });
  await app.add(takes);
  await app.review();

  const applied = await page.evaluate(async url => {
    const { session } = await import(/* @vite-ignore */ url);
    return {
      logo: session.clip.properties.get('logo'),
      title: session.clip.properties.get('title'),
      description: session.clip.properties.get('description'),
      colour: session.clip.properties.get('annotationColour'),
    };
  }, HOOKS);
  // The fixed logo and colour are on the clip; the title and the description stay the clip's own.
  expect(applied).toEqual({ logo: 'graditone', title: '', description: '', colour: '#ff6c23' });
});
