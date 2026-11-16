import { test, expect } from '@playwright/test';

// Yarn inputs with native datalists expose "combobox", not "textbox".
const field = (page, name) => page.getByLabel(name, { exact: true });
const panel = (page) => page.getByTestId('fill-guide-panel');
const guideButton = (page, name) => panel(page).getByRole('button', { name, exact: true });
const rows = (page, kind) => page.locator(`[data-testid^="row-${kind}-"]`);

async function expectStep(page, title, target, { focused = true } = {}) {
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator('strong')).toHaveText(title);
  await expect(page.locator('.fill-guide-glow')).toHaveCount(1);
  await expect(target).toHaveAttribute('aria-describedby', /(?:^|\s)fill-guide-help(?:\s|$)/);
  // Check that the actual input's cell, not some unrelated field, is lit.
  await expect(target.locator('xpath=ancestor-or-self::*[contains(concat(" ", normalize-space(@class), " "), " fill-guide-glow ")]')).toHaveCount(1);
  if (focused) await expect(target).toBeFocused();
}

async function expectDismissed(page) {
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('.fill-guide-glow')).toHaveCount(0);
  await expect(page.locator('[aria-describedby~="fill-guide-help"]')).toHaveCount(0);
  await expect(page.getByTestId('button-fill-guide')).toHaveAttribute('aria-expanded', 'false');
}

async function storedSheet(page) {
  return page.evaluate(() => localStorage.getItem('loom-sheet-v2'));
}

test.beforeEach(async ({ page }) => {
  // No init-script resets: reload tests must see storage written by this test.
  await page.goto('./');
  await expectStep(page, 'Design No.', field(page, 'Design number'));
});

test('initial Design No. highlight and keyboard/button guide navigation', async ({ page }) => {
  const design = field(page, 'Design number');
  await expect(guideButton(page, 'Back')).toBeDisabled();
  await expect(page.getByTestId('button-fill-guide')).toHaveAttribute('aria-expanded', 'true');
  await design.fill('BROWSER-GUIDE-42');
  await design.press('Enter');
  await expectStep(page, 'Fabric width', field(page, 'Width'));
  await field(page, 'Width').fill('64');
  await field(page, 'Width').press('Shift+Enter');
  await expectStep(page, 'Design No.', design);
  await guideButton(page, 'Next').click();
  await expectStep(page, 'Fabric width', field(page, 'Width'));
  await guideButton(page, 'Skip').click();
  await expectStep(page, 'Design height', field(page, 'Design height'));
  await guideButton(page, 'Back').click();
  await expectStep(page, 'Fabric width', field(page, 'Width'));
  await expect(design).toHaveValue('BROWSER-GUIDE-42');
  await expect(field(page, 'Width')).toHaveValue('64');
});

for (const kind of ['warp', 'weft']) {
  test(`adding a ${kind} row preserves the active field and entered value`, async ({ page }) => {
    // Adding Warp changes the preceding step count; adding Weft changes the
    // active section. Both must preserve the existing row's identity.
    const target = field(page, 'Weft 2 yarn');
    const rowId = await rows(page, 'weft').nth(1).getAttribute('data-testid');
    await target.fill('Browser Focus Yarn');
    await expectStep(page, 'Weft 2 · Yarn name', target);
    const before = await rows(page, kind).count();
    await page.getByTestId(`button-add-${kind}`).click();
    await expect(rows(page, kind)).toHaveCount(before + 1);
    await expectStep(page, 'Weft 2 · Yarn name', page.getByTestId(rowId).getByLabel('Weft 2 yarn', { exact: true }));
    await expect(target).toHaveValue('Browser Focus Yarn');
    await target.press('Enter');
    await expectStep(page, 'Weft 2 · CARD', field(page, 'Weft 2 card'));
  });
}

for (const { kind, label, lastTitle, lastField } of [
  { kind: 'warp', label: 'Warp', lastTitle: 'Selvedge · Denier', lastField: 'selvedge denier' },
  { kind: 'weft', label: 'Weft', lastTitle: 'Weft wastage', lastField: 'Weft wastage percentage' },
]) {
  test(`deleting a targeted middle ${kind} row advances into the next surviving row`, async ({ page }) => {
    const removedId = await rows(page, kind).nth(1).getAttribute('data-testid');
    const survivorId = await rows(page, kind).nth(2).getAttribute('data-testid');
    const before = await rows(page, kind).count();
    const target = field(page, `${label} 2 yarn`);
    await target.focus();
    await expectStep(page, `${label} 2 · Yarn name`, target);
    await page.getByRole('button', { name: `Remove ${kind} row 2`, exact: true }).click();
    await expect(rows(page, kind)).toHaveCount(before - 1);
    await expect(page.getByTestId(removedId)).toHaveCount(0);
    const survivor = page.getByTestId(survivorId).getByLabel(`${label} 2 denier`, { exact: true });
    await expectStep(page, `${label} 2 · Denier`, survivor);
    await survivor.press('Enter');
    await expectStep(page, `${label} 2 · Yarn name`, field(page, `${label} 2 yarn`));
  });

  test(`deleting the targeted last ${kind} row advances out of that section`, async ({ page }) => {
    const count = await rows(page, kind).count();
    const target = field(page, `${label} ${count} card`);
    await target.focus();
    await expectStep(page, `${label} ${count} · CARD`, target);
    await page.getByRole('button', { name: `Remove ${kind} row ${count}`, exact: true }).click();
    await expect(rows(page, kind)).toHaveCount(count - 1);
    await expectStep(page, lastTitle, field(page, lastField));
  });
}

test('removing a preceding row keeps the surviving target despite renumbering', async ({ page }) => {
  const survivorId = await rows(page, 'weft').nth(2).getAttribute('data-testid');
  await field(page, 'Weft 3 yarn').fill('Surviving Yarn');
  await expectStep(page, 'Weft 3 · Yarn name', field(page, 'Weft 3 yarn'));
  await page.getByRole('button', { name: 'Remove weft row 2', exact: true }).click();
  const survivor = page.getByTestId(survivorId).getByLabel('Weft 2 yarn', { exact: true });
  await expectStep(page, 'Weft 2 · Yarn name', survivor);
  await expect(survivor).toHaveValue('Surviving Yarn');
});

for (const dismissal of ['close button', 'Escape']) {
  test(`${dismissal} removes guide handling and restores sheet keyboard navigation`, async ({ page }) => {
    const denier = field(page, 'Warp 1 denier');
    await denier.focus();
    await expectStep(page, 'Warp 1 · Denier', denier);
    if (dismissal === 'Escape') await denier.press('Escape');
    else await page.getByRole('button', { name: 'Close fill guide', exact: true }).click();
    await expectDismissed(page);
    await expect(page.getByTestId('button-fill-guide')).toBeFocused();
    await denier.focus();
    await denier.press('Enter');
    // Guide Enter goes horizontally to Yarn; ordinary sheet Enter goes down.
    await expect(field(page, 'Warp 2 denier')).toBeFocused();
    // Ordinary sheet navigation treats Shift+Enter like Enter (down);
    // only the open guide uses it to go back.
    await field(page, 'Warp 2 denier').press('Shift+Enter');
    await expect(field(page, 'Warp 3 denier')).toBeFocused();
    await field(page, 'Warp 3 denier').press('ArrowUp');
    await expect(field(page, 'Warp 2 denier')).toBeFocused();
    await field(page, 'Warp 2 denier').press('ArrowUp');
    await expect(denier).toBeFocused();
    await denier.press('ArrowDown');
    await expect(field(page, 'Warp 2 denier')).toBeFocused();
    await field(page, 'Warp 2 denier').press('ArrowUp');
    await expect(denier).toBeFocused();
    await denier.press('End');
    await denier.press('ArrowRight');
    await expect(field(page, 'Warp 1 yarn')).toBeFocused();
    await expectDismissed(page);
  });
}

test('close, reload and reopen retain entered sheet values, not the old step', async ({ page }) => {
  await field(page, 'Design number').fill('GUIDE-PRESERVED-91');
  await field(page, 'Width').fill('67');
  await field(page, 'Weft 2 yarn').fill('Preserved Browser Yarn');
  await expectStep(page, 'Weft 2 · Yarn name', field(page, 'Weft 2 yarn'));
  const saved = await storedSheet(page);
  await page.getByRole('button', { name: 'Close fill guide', exact: true }).click();
  await expectDismissed(page);
  expect(await storedSheet(page)).toBe(saved);
  await page.getByTestId('button-fill-guide').click();
  await expectStep(page, 'Design No.', field(page, 'Design number'));
  expect(await storedSheet(page)).toBe(saved);
  await page.getByRole('button', { name: 'Close fill guide', exact: true }).click();
  await expectDismissed(page);
  await page.reload();
  await expectDismissed(page);
  await page.getByTestId('button-fill-guide').click();
  await expectStep(page, 'Design No.', field(page, 'Design number'));
  await expect(field(page, 'Design number')).toHaveValue('GUIDE-PRESERVED-91');
  await expect(field(page, 'Width')).toHaveValue('67');
  await expect(field(page, 'Weft 2 yarn')).toHaveValue('Preserved Browser Yarn');
  // Reload hydrates calculated weights from inputs. Compare entered values
  // and row identity, not incidental serialized formula-cache values.
  const reloaded = JSON.parse(await storedSheet(page));
  expect(reloaded.weftRows.map((row) => row.id)).toEqual(JSON.parse(saved).weftRows.map((row) => row.id));
});

test('Cancel Reset pauses and restores the guide without changing entered values', async ({ page }) => {
  await field(page, 'Design number').fill('CANCEL-RESET-73');
  await field(page, 'Weft 2 denier').fill('321');
  await expectStep(page, 'Weft 2 · Denier', field(page, 'Weft 2 denier'));
  const saved = await storedSheet(page);
  await page.getByTestId('button-reset').click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('.fill-guide-glow')).toHaveCount(0);
  await page.getByTestId('reset-sheet-cancel').click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // The dialog may restore focus to its Reset trigger. Assert guide resumption
  // separately, then use Next to verify the guide still operates.
  await expectStep(page, 'Weft 2 · Denier', field(page, 'Weft 2 denier'), { focused: false });
  await expect(field(page, 'Design number')).toHaveValue('CANCEL-RESET-73');
  await expect(field(page, 'Weft 2 denier')).toHaveValue('321');
  expect(await storedSheet(page)).toBe(saved);
  await guideButton(page, 'Next').click();
  await expectStep(page, 'Weft 2 · Yarn name', field(page, 'Weft 2 yarn'));
  await page.reload();
  await expectStep(page, 'Design No.', field(page, 'Design number'));
  await expect(field(page, 'Design number')).toHaveValue('CANCEL-RESET-73');
  await expect(field(page, 'Weft 2 denier')).toHaveValue('321');
});
