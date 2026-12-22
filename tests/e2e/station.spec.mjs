import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const time = 'V4TEST';
const path = `?teamId=${time}`;
const completionKey = 'nitzanim_v1_station05_complete';
const next = '../nitzanim-race-06-python-lab/';
let failures;

test.beforeEach(async ({page}) => {
  failures = [];
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('pageerror', error => failures.push(error.message));
});
test.afterEach(() => expect(failures, 'No console.error or uncaught error').toEqual([]));

async function open(page) {
  await page.goto(path);
  await expect(page.locator('#data-loading')).toBeHidden();
  await expect(page.locator('#race-loading')).toBeHidden();
  await expect(page.locator('main')).toBeVisible();
}

async function longPress(page) {
  await page.locator('#staff-logo').focus();
  await page.keyboard.down('Space');
  await expect(page.locator('#staff-dialog')).toBeVisible({timeout:2500});
  await page.keyboard.up('Space');
}

async function scan(page) {
  const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(scan.violations.map(({id,nodes}) => ({id, nodes:nodes.map(({target, failureSummary}) => ({target,failureSummary}))}))).toEqual([]);
}

test('RTL map, storage isolation, accessible controls and opt-in audio', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('nitzanim_v1_station01_complete','true');
    localStorage.setItem('nitzanim_v1_team_name','בדיקה');
    localStorage.setItem('nitzanim_v1_start_time','1700000000000');
    localStorage.setItem('nitzanim_v1_station03_manifesto','בדיקה');
  });
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(page.locator('#race-total')).toHaveText('1 מתוך 6 הושלמו');
  await page.locator('[data-station-step="01"]').click();
  await expect(page.locator('#race-detail')).toContainText('הושלמה');
  await expect(page.locator('[data-station-step="05"]')).toHaveAttribute('aria-current','step');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','false');
  await page.locator('#sound').click();
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','true');
  await page.locator('#sound').click();
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','false');
  await scan(page);
  await page.locator('#open-discussion').click();
  await expect(page.locator('#discussion-dialog')).toBeVisible();
  await expect(page.locator('#discussion-dialog')).toContainText('איזו פעולת הקשבה');
  await scan(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#open-discussion')).toBeFocused();
  expect(await page.evaluate(() => ['nitzanim_v1_station01_complete','nitzanim_v1_team_name','nitzanim_v1_start_time','nitzanim_v1_station03_manifesto'].map(key => localStorage.getItem(key)))).toEqual(['true','בדיקה','1700000000000','בדיקה']);
});

test('guide long press and wrong/right code, offline refresh with full content', async ({page,context}) => {
  await open(page);
  await page.waitForFunction(async () => {
    const cache = await caches.open('nitzanim_v1_station05_shell_v5');
    return Boolean(navigator.serviceWorker.controller && await cache.match('./data/social-circle.json'));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#data-loading')).toBeHidden();
  await expect(page.locator('#data-fallback')).toBeHidden();
  await page.locator('[data-mode="architect"]').click();
  await page.locator('#diagram-toggle').click();
  await expect(page.locator('#diagram')).toBeVisible();
  await page.locator('#staff-logo').click();
  await expect(page.locator('#staff-dialog')).toBeHidden();
  await longPress(page);
  await page.locator('#staff-pin').fill('0000');
  await page.locator('#staff-form button[type="submit"]').click();
  await expect(page.locator('#staff-error')).toContainText('הקוד לא מתאים');
  await expect(page.locator('#result')).toBeHidden();
  await scan(page);
  await page.locator('#staff-pin').fill('2912');
  await page.locator('#staff-form button[type="submit"]').click();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect(page.locator('#next')).toHaveAttribute('href',next);
  expect(await page.evaluate(key => localStorage.getItem(key),completionKey)).toBe('true');
  await page.reload();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect(page.locator('#race-total')).toHaveText('1 מתוך 6 הושלמו');
  await expect(page.locator('#diagram')).toBeHidden();
  await scan(page);
});

test('eight unique peer cards, distinct insights, timer, rotation and normal finish', async ({page}) => {
  await page.clock.install();
  await open(page);
  const dealt = new Set();
  for (let index = 0; index < 8; index++) {
    await page.locator('#peer-draw').click();
    dealt.add(await page.locator('#peer-prompt').textContent());
    if (index === 2) {
      const active = await page.locator('#peer-prompt').textContent();
      await page.reload();
      await expect(page.locator('#peer-prompt')).toHaveText(active);
    }
  }
  expect(dealt.size).toBe(8);
  const last = await page.locator('#peer-prompt').textContent();
  await page.locator('#peer-draw').click();
  await expect(page.locator('#peer-prompt')).not.toHaveText(last);
  for (let index=0; index<3; index++) await page.locator(`[data-insight-toggle="${index}"]`).click();
  await page.locator('#insight-1').fill('מצאנו תחביב משותף');
  await page.locator('#insight-2').fill('מצאנו תחביב משותף!');
  await expect(page.locator('#insight-error-2')).toBeVisible();
  await page.locator('#insight-3').fill('יש לנו סבלנות');
  await page.locator('[data-mode="circle"]').click();
  await page.locator('#draw').click();
  const dilemma = await page.locator('#dilemma-title').textContent();
  await page.locator('#start').click();
  await expect(page.locator('#clock')).toHaveText(/0[23]:\d\d/);
  await expect(page.locator('#rotate-roles')).toBeDisabled();
  await page.clock.fastForward(66_000);
  await expect(page.locator('#rotate-roles')).toBeEnabled();
  await page.locator('#rotate-roles').click();
  await expect(page.locator('#round-label')).toContainText('סבב שני');
  await expect(page.locator('#dilemma-title')).toHaveText(dilemma);
  await expect(page.locator('#twist')).toBeVisible();
  for (const box of await page.locator('[data-check]').all()) await box.check();
  await expect(page.locator('#unlock')).toBeDisabled();
  await page.locator('#insight-2').fill('למדנו להקשיב לפני שמגיבות');
  await expect(page.locator('#unlock')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#clock')).toHaveText(/0[12]:\d\d/);
  await expect(page.locator('#twist')).toBeVisible();
  await expect(page.locator('#insight-2')).toHaveValue('למדנו להקשיב לפני שמגיבות');
  await page.locator('#unlock').click();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await scan(page);
});
