import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const facilitatorPin = '7096';
const time = 'V4TEST';
const path = `?teamId=${time}`;
const completionKey = 'nitzanim_v1_station05_complete';
const hub = 'https://nitzanim-learning.github.io/nitzanim-race-hub/';
const next = `${hub}#stations-heading`;
let failures;
let posts;
const progress = 'https://dqskpereaqhyyqgpgmkz.supabase.co/rest/v1/race_progress';

test.beforeEach(async ({page,context}) => {
  failures = []; posts = [];
  // Keep the production verifier and offline cache intact with an isolated test credential.
  await page.addInitScript((pin) => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (algorithm, bytes) => {
      if (algorithm === 'SHA-256' && new TextDecoder().decode(bytes) === pin) {
        const publishedDigest = '712dca40936b39ce670dc803736fe3735cf99311030a928de039a36f77926230';
        return Promise.resolve(Uint8Array.from(publishedDigest.match(/../g), pair => parseInt(pair, 16)).buffer);
      }
      return digest(algorithm, bytes);
    };
  }, facilitatorPin);
  await context.route("**/*supabase.co/**", route => route.fulfill({json: [], headers: {"Access-Control-Allow-Origin":"*"}}));
  await context.route(url => url.href.startsWith(progress), async route => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postDataJSON());
      return route.fulfill({status:201,headers:{'Access-Control-Allow-Origin':'*'}});
    }
    return route.fulfill({json:Array.from({length:6}, (_,i) => ({team_name:'צוות בדיקה',station:i+1})),headers:{'Access-Control-Allow-Origin':'*'}});
  });
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('pageerror', error => failures.push(error.message));
});
test.afterEach(() => expect(failures, 'No console.error or uncaught error').toEqual([]));

async function open(page) {
  await page.goto(path);
  await expect(page.locator('#data-loading')).toBeHidden();
  await expect(page.locator('#race-loading')).toBeHidden();
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('#station-splash')).toBeHidden();
}

async function exposeOptionalShelf(page) {
  await page.locator('#activity-extras').evaluate(details => { details.open = true; });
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
  if (await page.locator('#global-count').count()) await expect(page.locator('#global-count')).toHaveText('קבוצה אחת כבר סיימה את המרוץ');
  if (await page.locator("#station-more").count()) await page.locator("#station-more summary").click();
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
  if (await page.locator('#open-wrapup').count()) {
    await page.locator('[data-mode="circle"]').click();
    await page.locator('#open-wrapup').click();
  }
  await page.locator('#open-discussion').click();
  await expect(page.locator('#discussion-dialog')).toBeVisible();
  await expect(page.locator('#discussion-dialog')).toContainText(/איזו פעולת הקשבה|מה מישהי אמרה/);
  await scan(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#open-discussion')).toBeFocused();
  expect(await page.evaluate(() => ['nitzanim_v1_station01_complete','nitzanim_v1_team_name','nitzanim_v1_start_time','nitzanim_v1_station03_manifesto'].map(key => localStorage.getItem(key)))).toEqual(['true','בדיקה','1700000000000','בדיקה']);
});

test('guide long press and wrong/right code, offline refresh with full content', async ({page,context}) => {
  await open(page);
  await page.waitForFunction(async () => {
    return Boolean(navigator.serviceWorker.controller && await caches.match('./data/social-circle.json'));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#data-loading')).toBeHidden();
  await expect(page.locator('#data-fallback')).toBeHidden();
  await expect(page.locator('#global-count')).toBeHidden();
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
  await page.locator('#staff-pin').fill(facilitatorPin);
  await page.locator('#staff-form button[type="submit"]').click();
  if (await page.locator('#staff-menu').count()) {
    await expect(page.locator('#staff-menu')).toBeVisible();
    await expect(page.locator('#result')).toBeHidden();
    expect(await page.evaluate(key => localStorage.getItem(key),completionKey)).toBeNull();
    await scan(page);
    await page.locator('#staff-release').click();
  }
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect(page.locator('#next')).toHaveAttribute('href',next);
  expect(await page.evaluate(key => localStorage.getItem(key),completionKey)).toBe('true');
  await page.reload();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect(page.locator('#race-total')).toHaveText('1 מתוך 6 הושלמו');
  await expect(page.locator('#diagram')).toBeHidden();
  await scan(page);
});

test('eight optional peer cards, one takeaway, timer, rotation and normal finish', async ({page}) => {
  test.setTimeout(40_000);
  await page.clock.install();
  await open(page);
  const staged = await page.locator('#open-wrapup').count();
  if (staged) {
    await page.locator('[data-mode="circle"]').click();
    await page.locator('#open-wrapup').click();
  }
  await expect(page.locator('#peer-draw')).toBeHidden();
  await page.locator('#station-05-extras > summary').click();
  await page.locator('#peer-extra > summary').click();
  const dealt = new Set();
  for (let index = 0; index < 8; index++) {
    await page.locator('#peer-draw').click();
    await expect(page.locator('#peer-draw')).not.toHaveAttribute('aria-disabled','true');
    dealt.add(await page.locator('#peer-prompt').textContent());
    if (index === 2) {
      const active = await page.locator('#peer-prompt').textContent();
      await page.reload();
      if (staged) await page.locator('#open-wrapup').click();
      await page.locator('#station-05-extras > summary').click();
      await page.locator('#peer-extra > summary').click();
      await expect(page.locator('#peer-prompt')).toHaveText(active);
    }
  }
  expect(dealt.size).toBe(8);
  const last = await page.locator('#peer-prompt').textContent();
  await page.locator('#peer-draw').click();
  await expect(page.locator('#peer-prompt')).not.toHaveText(last);
  await expect(page.locator('[data-insight-input]')).toHaveCount(1);
  await page.locator('#insight-1').fill('12!');
  await expect(page.locator('#insight-error-1')).toBeVisible();
  if (staged) await page.locator('#back-to-round').click();
  else await page.locator('[data-mode="circle"]').click();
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
  if (staged) await page.locator('#open-wrapup').click();
  for (const box of await page.locator('[data-check]').all()) await box.check();
  await expect(page.locator('#unlock')).toBeDisabled();
  await expect(page.locator('#finish-note')).toContainText('כתבו משפט אחד');
  await page.locator('#insight-1').fill('למדנו להקשיב לפני שמגיבות');
  await expect(page.locator('#unlock')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#clock')).toHaveText(/0[12]:\d\d/);
  await expect(page.locator('#twist')).toBeVisible();
  if (staged) await page.locator('#open-wrapup').click();
  await expect(page.locator('#insight-1')).toHaveValue('למדנו להקשיב לפני שמגיבות');
  await page.locator('#unlock').click();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  if (await page.locator('#global-count').count()) await expect.poll(() => posts).toEqual([{team_name:'קבוצה',station:5}]);
  await scan(page);
});

test('V5 offline mystery storyteller, mobile swipe, no persistent answers', async ({page,context},testInfo) => {
  test.setTimeout(65_000);
  await open(page);
  test.skip(!await page.locator('#mystery-dialog').count(), 'V5 assets staged only');
  await page.waitForFunction(async () => Boolean(navigator.serviceWorker.controller && await caches.match('./data/social-circle.json')));
  await context.setOffline(true);
  await page.reload();
  const staged = await page.locator('#open-wrapup').count();
  if (staged) {
    await page.locator('[data-mode="circle"]').click();
    await page.locator('#open-wrapup').click();
  }
  await page.locator('#station-05-extras > summary').click();
  await page.locator('#peer-extra > summary').click();
  for (let i = 0; i < 8 && !await page.locator(staged ? '#mystery-more' : '#mystery-open').isVisible(); i++) {
    await page.locator('#peer-draw').click();
    await expect(page.locator('#peer-draw')).not.toHaveAttribute('aria-disabled','true');
  }
  if (staged) await page.locator('#mystery-more summary').click();
  await page.locator('#mystery-open').click();
  await expect(page.locator('#mystery-dialog')).toBeVisible();
  await scan(page);
  const privateAnswer = 'אני יודעת לתקן עפיפון';
  await page.locator('#mystery-answer').fill(privateAnswer);
  await page.locator('#mystery-hide').click();
  await expect(page.locator('#mystery-answer')).toHaveValue('');
  await expect(page.locator('#mystery-clue')).toHaveText('');
  await page.locator('#mystery-read').click();
  await expect(page.locator('#mystery-clue')).toHaveText(privateAnswer);
  expect(await page.evaluate(value => Object.values(localStorage).some(item => item.includes(value)),privateAnswer)).toBe(false);
  await page.locator('#mystery-close').click();
  await expect(page.locator('#mystery-open')).toBeFocused();
  await expect(page.locator('#mystery-clue')).toHaveText('');
  await page.locator('#mystery-open').click();
  await page.locator('#mystery-answer').fill(privateAnswer);
  await page.locator('#mystery-fiction-open').press('Enter');
  const fiction=page.locator('#mystery-fiction'), options=fiction.locator('#mystery-fiction-options').getByRole('button');
  await expect(page.locator('#mystery-fiction-heading')).toBeFocused();
  await expect(page.locator('#mystery-answer')).toHaveValue('');
  await expect(page.locator('#mystery-answer')).toBeHidden();
  const clue=await fiction.locator('#mystery-fiction-clue').textContent();
  await options.nth(0).click(); await expect(fiction.locator('#mystery-fiction-status')).toContainText('עוד לא');
  const extra=fiction.locator('#mystery-second-clue');
  await expect(extra).toBeHidden();
  await fiction.locator('#mystery-fiction-second').press('Enter');
  await expect(extra).toHaveText(/הקוראת השנייה.*סימנים לשבילים/); await expect(extra).toBeFocused();
  await options.nth(1).click(); await expect(fiction.locator('#mystery-fiction-status')).toContainText('אפשר להראות דרך בעזרת מפה');
  const reply=fiction.locator('#mystery-reply');
  await reply.locator('summary').press('Enter');
  await expect(reply.locator('#mystery-reply-line')).toContainText('הדרך לחדר האוכל');
  await reply.getByRole('button').nth(2).click(); await expect(reply.getByRole('status')).toContainText('נסו תגובה');
  await reply.getByRole('button').first().click(); await expect(reply.getByRole('status')).toContainText('שואלת לפני שמציעה עזרה');
  await scan(page);
  await reply.screenshot({path:testInfo.outputPath('station-05-round11.png')});
  const pair=fiction.locator('#mystery-pair'); await pair.locator('summary').press('Enter');
  const handoff=pair.locator('#pair-next'), pairClue=pair.locator('#pair-clue'), teamChoices=pair.locator('#pair-options');
  await expect(pairClue).toBeHidden();await expect(teamChoices).toBeHidden();
  await handoff.click();await expect(pairClue).toHaveText('הצורה היתה משולש.');await expect(pairClue).toBeFocused();
  await handoff.click();await expect(pairClue).toHaveText('הצבע היה כחול.');
  await handoff.click();await expect(pairClue).toBeHidden();await expect(pairClue).toBeEmpty();
  await expect(teamChoices.getByRole('button').first()).toBeFocused();
  await teamChoices.getByRole('button').first().click();await expect(pair.getByRole('status')).toContainText('עוד לא');
  await teamChoices.getByRole('button').nth(1).click();await expect(pair.getByRole('status')).toContainText('נכון');
  await expect(teamChoices.getByRole('button').nth(1)).toHaveAttribute('aria-pressed','true');
  await expect(teamChoices.getByRole('button').first()).toHaveAttribute('aria-pressed','false');
  await page.mouse.move(4,4);
  await scan(page);
  await pair.screenshot({path:testInfo.outputPath('station-05-round12.png')});
  const kit=fiction.locator('#mystery-kit'), kitOptions=kit.locator('#kit-options'), kitCheck=kit.locator('#kit-check');
  await kit.locator('summary').press('Enter'); await expect(kitCheck).toBeDisabled();
  await kitOptions.getByRole('button',{name:'מפה מתקפלת'}).click();
  await kitOptions.getByRole('button',{name:'שלטי חצים'}).click();
  await kitOptions.getByRole('button',{name:'פנס קטן'}).click();
  await expect(kit.getByRole('status')).toContainText('כבר בחרתן שני פריטים');
  await kitCheck.click(); await expect(kit.getByRole('status')).toContainText('אור בחושך');
  await kitOptions.getByRole('button',{name:'מפה מתקפלת'}).click();
  await kitOptions.getByRole('button',{name:'פנס ראש'}).click();
  await kitCheck.click(); await expect(kit.getByRole('status')).toContainText('שני הצרכים מכוסים');
  await page.mouse.move(4,4); await kit.screenshot({path:testInfo.outputPath('station-05-round13.png')});
  await page.locator('#mystery-fiction-next').click();
  await expect(fiction.locator('#mystery-fiction-clue')).not.toHaveText(clue);
  await expect(extra).toBeHidden(); await expect(extra).toHaveText('');
  await expect(reply).toBeHidden(); await expect(reply.locator('#mystery-reply-line')).toHaveText('');
  await expect(kit).toBeHidden(); await expect(kitOptions.getByRole('button')).toHaveCount(0);
  await expect(pair).toBeHidden(); await expect(pairClue).toBeEmpty(); await expect(teamChoices.getByRole('button')).toHaveCount(0);
  await expect(fiction.locator('#mystery-fiction-status')).toHaveText('');
  await page.locator('#mystery-close').click();
  const card = await page.locator('#peer-prompt').textContent();
  if (test.info().project.name.includes('mobile')) {
    const tile = page.locator('#peer-tile');
    await tile.dispatchEvent('pointerdown',{isPrimary:true,pointerType:'touch',pointerId:5,clientX:20,clientY:45});
    await tile.dispatchEvent('pointerup',{isPrimary:true,pointerType:'touch',pointerId:5,clientX:130,clientY:49});
    await expect(page.locator('#peer-prompt')).not.toHaveText(card);
    await expect(page.locator('#peer-draw')).not.toHaveAttribute('aria-disabled','true');
  }
  expect(await page.evaluate(() => document.fonts.check('20px "Secular One"', 'מעגל'))).toBe(true);
  await scan(page);
});

test('V5 demo isolated, reduced motion and audio, bonus, hidden letter, trivia', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(() => {
    localStorage.setItem('nitzanim_v1_team_name','קבוצת הברק');
    localStorage.setItem('nitzanim_v1_hub_registered_team','קבוצת הברק');
    localStorage.setItem('nitzanim_v1_start_time', String(Date.now() - 240_000));
  });
  await open(page);
  test.skip(!await page.locator('#staff-menu').count(), 'V5 assets staged only');
  await expect(page.locator('#sound')).toBeHidden();
  await expect(page.locator('#team-greeting')).toContainText('קבוצת הברק');
  await expect(page.locator('#race-elapsed')).toHaveText(/00:04:\d\d/);
  expect(await page.locator('.ambient').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await longPress(page);
  await page.locator('#staff-pin').fill(facilitatorPin);
  await page.locator('#staff-form button[type="submit"]').click();
  await page.locator('#staff-demo').click();
  await expect(page.locator('#demo-banner')).toBeVisible();
  await page.locator('#demo-play').click();
  await expect(page.locator('#circle')).toBeVisible();
  if (await page.locator('#open-wrapup').count()) await page.locator('#open-wrapup').click();
  await page.locator('#station-05-extras > summary').click();
  await page.locator('#peer-extra > summary').click();
  await page.locator('#peer-draw').click();
  await expect(page.locator('#peer-draw')).not.toHaveAttribute('aria-disabled','true');
  await page.locator('#demo-result').click();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#practice-05')).toBeHidden();
  await expect(page.locator('.hidden-letter')).toHaveText('י');
  if (await page.locator('#finish-more').count()) await page.locator('#finish-more summary').click();
  await page.locator('#bonus-open').click();
  await expect(page.locator('#bonus-dialog')).toBeVisible();
  await scan(page);
  await page.keyboard.press('Escape');
  await page.locator('#next').click();
  await expect(page.locator('#trivia-dialog')).toBeVisible();
  await scan(page);
  await page.locator('#trivia-options button').first().click();
  await expect(page.locator('#trivia-feedback')).not.toBeEmpty();
  await page.locator('#trivia-skip').click();
  await expect(page.locator('#trivia-dialog')).toBeHidden();
  await page.locator('#demo-exit').click();
  await expect(page.locator('#result')).toBeHidden();
  await expect(page.locator('#activity')).toBeHidden();
  expect(posts).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
  await page.emulateMedia({media:'print'});
  await expect(page.locator('.print-backup')).toBeVisible();
  await expect(page.locator('.print-backup')).toContainText('מציירות לפי הוראות · 4 דקות');
  await expect(page.locator('main')).toBeHidden();
});

test('V5 real release sends nickname once and trivia returns to the race map', async ({page,context}) => {
  await page.addInitScript(() => { localStorage.setItem('nitzanim_v1_team_name','ענן קוד'); localStorage.setItem('nitzanim_v1_hub_registered_team','ענן קוד'); localStorage.setItem('nitzanim_v1_start_time', '1700000000000'); });
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  test.skip(!await page.locator('#staff-menu').count(), 'V5 assets staged only');
  const original = await page.locator('#next').getAttribute('href');
  const target = new URL(original,page.url()).href;
  expect(target).toBe(next);
  await context.route(hub, route => route.fulfill({body:'Original destination reached'}));
  await longPress(page);
  await page.locator('#staff-pin').fill(facilitatorPin);
  await page.locator('#staff-form button[type="submit"]').click();
  expect(posts).toEqual([]);
  await page.locator('#staff-release').click();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect.poll(() => posts).toEqual([{team_name:'ענן קוד',station:5}]);
  await page.reload();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  expect(posts).toHaveLength(1);
  await page.locator('#next').click();
  await expect(page.locator('#trivia-dialog')).toBeVisible();
  await page.locator('#trivia-skip').click();
  await expect(page).toHaveURL(target);
  await expect(page.locator('body')).toContainText('Original destination reached');
});

test('UX keeps two options above the fold and shows only the selected round', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  test.skip(!await page.locator('#choice').count(), 'Simplified entry not activated yet');
  const architect = page.locator('[data-mode="architect"]');
  const circle = page.locator('[data-mode="circle"]');
  for (const button of [architect, circle]) {
    const {y,height,width} = await button.boundingBox();
    expect(y + height).toBeLessThanOrEqual(page.viewportSize().height);
    expect(Math.min(height,width)).toBeGreaterThanOrEqual(44);
  }
  await expect(architect).toContainText('דף ועט או לוח בטלפון');
  await expect(architect.locator('strong')).toHaveText('מציירות לפי הוראות');
  const choiceRule = architect.locator('#architect-choice-rule');
  await expect(choiceRule).toBeVisible();
  await expect(choiceRule).toHaveText('רק האדריכלית רואה את התרשים. לא מכסות עיניים ולא זזות ממקום למקום.');
  await expect(circle).toContainText('צריך רק טלפון');
  await expect(page.locator('#roles')).toBeHidden();
  if (await page.locator('script[src="js/station-main.js"]').count()) {
    await expect(page.locator('#offline-help')).toHaveCount(0);
    await expect(page.getByText(/אין קליטה|בלי קליטה|מצב טיסה/)).toHaveCount(0);
  }
  await circle.click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  await expect(page.locator('#selected-route')).toContainText('נבחר');
  await expect(page.locator('#circle')).toBeVisible();
  await expect(page.locator('#architect')).toBeHidden();
  await expect(page.locator('#wrapup')).toBeHidden();
  await expect(page.locator('#rotate-note')).toContainText('הפעילו את הטיימר');
  await scan(page);
  await page.locator('#switch-activity').click();
  await architect.click();
  await expect(page.locator('#selected-route')).toHaveText('נבחר: מציירות לפי הוראות');
  await expect(page.locator('#architect h3')).toHaveText('מציירות לפי הוראות');
  await expect(page.locator('#architect .safety-note')).toContainText('לא מכסות עיניים');
  await expect(page.locator('#circle')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await scan(page);
});

test('architect text never gives the diagram away while hidden', async ({page}, testInfo) => {
  await open(page);
  await page.locator('[data-mode="architect"]').click();
  const box = page.locator('#diagram-text'), cells = box.locator('li'), toggle = page.locator('#diagram-toggle');
  await expect(box).toBeHidden(); await expect(cells).toHaveCount(0);
  await toggle.click();
  await box.locator('summary').focus(); await page.keyboard.press('Enter');
  await expect(cells).toHaveCount(6);
  const first = await cells.first().textContent();
  await expect(page.locator('#diagram-description')).toContainText(first);
  await box.screenshot({path:testInfo.outputPath('station-05-round3.png')});
  await scan(page);
  await toggle.click();
  await expect(cells).toHaveCount(0); await expect(box).toBeHidden();
  await toggle.click();
  await expect(box).not.toHaveAttribute('open','');
  await expect(cells.first()).toHaveText(first);
});

test('optional on-phone builder hides the reference and compares six locations only in round two',async ({page,context},testInfo) => {
  await page.clock.install(); await open(page);
  await page.locator('[data-mode="architect"]').click();
  const toggle=page.locator('#diagram-toggle'), diagram=page.locator('#diagram'), board=page.locator('#builder-board');
  await toggle.click(); await expect(diagram).toBeVisible();
  const answers=await page.evaluate(() => JSON.parse(localStorage.getItem('nitzanim_v1_station05_team_V4TEST')).layout.map(i=>i[0]));
  await board.locator('summary').press('Enter');
  await expect(diagram).toBeHidden(); await expect(diagram.locator('desc')).toHaveCount(0);
  await expect(page.locator('#diagram-text-cells li')).toHaveCount(0);
  const fields=board.locator('select');
  for (const [i,answer] of answers.entries()) await fields.nth(i).selectOption(i===0 ? answers[1] : answer);
  const compare=board.locator('#builder-compare'), feedback=board.locator('#builder-feedback');
  const rowHint=board.locator('#builder-rows'), rows=board.locator('#builder-rows-feedback');
  await expect(compare).toBeDisabled(); await expect(rowHint).toBeHidden();
  await page.locator('#start').click(); await page.clock.fastForward(35_000); await page.locator('#rotate-roles').click();
  await compare.press('Enter'); await expect(feedback).toContainText('5 מתוך 6');
  await expect(rowHint).toBeVisible(); await expect(rows).toBeEmpty(); await rowHint.press('Enter');
  await expect(rows).toContainText('בשורה העליונה: 2 מתוך 3. בשורה התחתונה: 3 מתוך 3.');
  await expect(page.locator('#diagram-text-cells li')).toHaveCount(0);
  await page.clock.fastForward(3200); await page.mouse.move(4,4);
  await page.screenshot({path:testInfo.outputPath('station-05-round14.png')});
  await expect(diagram).toBeHidden();
  await toggle.click(); await expect(board).not.toHaveAttribute('open',''); await expect(diagram).toBeVisible();
  await board.locator('summary').click(); await expect(diagram).toBeHidden();
  await fields.first().selectOption(answers[0]); await expect(rowHint).toBeHidden(); await expect(rows).toBeEmpty();
  await compare.click(); await expect(feedback).toContainText('כל שש הצורות במקום'); await expect(rowHint).toBeHidden();
  await expect(page.locator('#open-wrapup')).toBeEnabled();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true); await page.reload();
  await board.locator('summary').click();
  await expect(fields.first()).toHaveValue(answers[0]); await expect(diagram).toBeHidden();
  const left=await fields.first().boundingBox(), right=await fields.nth(2).boundingBox();
  expect(left.x).toBeLessThan(right.x);
  await compare.click(); await expect(feedback).toContainText('כל שש הצורות במקום');
  const result=await feedback.boundingBox(), returnLink=await page.locator('body > .race-return-map').boundingBox();
  expect(result.y + result.height).toBeLessThanOrEqual(returnLink.y);
  await scan(page); await page.screenshot({path:testInfo.outputPath('station-05-round7.png')});
});

test.describe('without a station cache', () => {
  test.use({serviceWorkers:'block'});
  test('keeps the chosen dilemma when its deck is missing on reload', async ({page},testInfo) => {
    await page.clock.install(); await open(page);
    await page.locator('[data-mode="circle"]').click(); await page.locator('#draw').click();
    const title=await page.locator('#dilemma-title').textContent();
    await page.locator('#start').click(); await page.clock.fastForward(66_000); await page.locator('#rotate-roles').click();
    const twist=await page.locator('#twist-text').textContent();
    await page.route('**/data/social-circle.json',route=>route.fulfill({json:{}}));
    await page.reload();
    await expect(page.locator('#data-fallback')).toContainText('הכרטיס שבחרתן נשמר');
    await expect(page.locator('#dilemma-title')).toHaveText(title);
    await expect(page.locator('#twist-text')).toHaveText(twist);
    await expect(page.locator('#draw')).toBeDisabled();
    await page.locator('#dilemma').screenshot({path:testInfo.outputPath('station-05-round5.png')});
  });
});

test('two optional surprises build on the same decision without blocking the race', async ({page,context},testInfo) => {
  await page.clock.install(); await open(page);
  await exposeOptionalShelf(page);
  await page.locator('[data-mode="circle"]').click();
  const challenge = page.locator('#pressure-challenge');
  await expect(challenge).toBeHidden();
  await page.locator('#start').click(); await page.clock.fastForward(35_000); await page.locator('#rotate-roles').click();
  await expect(challenge).toBeVisible();
  await expect(challenge).not.toHaveAttribute('open','');
  await expect(challenge).toContainText('השעון ממשיך לרוץ');
  await expect(page.locator('#open-wrapup')).toBeEnabled();
  await challenge.locator('summary').click();
  const draw=challenge.locator('#pressure-draw');
  const first=challenge.locator('#pressure-first');
  const second=challenge.locator('#pressure-second');
  await draw.press('Enter');
  await expect(first).not.toHaveText(''); await expect(second).toBeHidden();
  const firstText=await first.textContent();
  await draw.press('Enter'); await expect(second).not.toHaveText('');
  const secondText=await second.textContent();
  expect(secondText).not.toBe(firstText);
  await expect(draw).toBeFocused(); await expect(draw).toBeDisabled();
  await expect(page.locator('#open-wrapup')).toBeEnabled();
  await expect(page.locator('#clock')).not.toHaveText('00:00');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true); await page.reload();await exposeOptionalShelf(page);
  await challenge.locator('summary').click();
  await expect(first).toHaveText(firstText); await expect(second).toHaveText(secondText);
  await scan(page);
  await page.screenshot({path:testInfo.outputPath('station-05-round6.png')});
  await page.locator('#open-wrapup').click();
  await expect(page.locator('#peer-heading')).toBeVisible();
});

test('inactivity hints change when the team chooses an activity', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install();
  await open(page);
  const hint = page.locator('#choice #station-hint');
  await expect(hint).toBeAttached();
  await expect(hint).toBeHidden();
  await page.clock.fastForward(181000);
  await hint.locator('button').click();
  await expect(page.locator('#choice #station-hint [role=status]')).toContainText('בחרו מסלול');
  await hint.locator('button').click();
  await expect(hint.locator('[role=status]')).toContainText('תפקידים');
  await page.locator('[data-mode=circle]').click();
  const playHint = page.locator('#play #station-hint');
  await expect(playHint).toBeAttached();
  await expect(playHint).toBeHidden();
  await page.clock.fastForward(181000);
  await playHint.locator('button').click();
  await expect(playHint.locator('[role=status]')).toContainText('תור');
});

test('one local PIN, one assistance step, and optional practice after the real finish', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('nitzanim_v1_team_name','צוות תרגול');
    localStorage.setItem('nitzanim_v1_hub_registered_team','צוות תרגול');
    localStorage.setItem('nitzanim_v1_start_time','1700000000000');
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const practice = page.locator('#practice-05');
  await expect(practice).toBeHidden();
  await page.locator('#choice .race-assist-button').click();
  const assist = page.locator('.race-assist-dialog');
  await assist.locator('input').fill('0000');
  await assist.locator('button[type=submit]').click();
  await expect(assist.getByRole('status')).toContainText('הקוד לא מתאים');
  await expect(page.locator('#roles')).toBeHidden();
  await assist.locator('input').fill(facilitatorPin);
  await assist.locator('button[type=submit]').click();
  await expect(page.locator('#roles')).toBeVisible();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#result')).toBeHidden();
  await expect(practice).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key),completionKey)).toBeNull();
  expect(posts).toEqual([]);
  await longPress(page);
  await page.locator('#staff-pin').fill(facilitatorPin);
  await page.locator('#staff-form button[type=submit]').click();
  await expect(page.locator('#staff-menu')).toBeVisible();
  await expect(practice).toBeHidden();
  await page.locator('#staff-release').click();
  await expect(practice).toBeVisible();
  await expect.poll(() => posts).toEqual([{team_name:'צוות תרגול',station:5}]);
  await practice.locator(':scope > summary').click();
  await expect(practice).toContainText('שלושה טושים');
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await practice.locator('[data-practice-skip]').click();
  await expect(practice).not.toHaveAttribute('open','');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
  expect(posts).toHaveLength(1);
  await page.reload();
  await expect(practice).toBeVisible();
  expect(posts).toHaveLength(1);
});

test('local six-station completion stops only the display and points to official results', async ({page}) => {
  await page.goto('./');
  await page.evaluate(() => {
    const seed=(key,value)=>localStorage.setItem(`nitzanim_v1_${key}`,value);
    seed('team_name','Local test'); seed('hub_registered_team','Local test'); seed('start_time',Date.now()-30000);
    for(let i=1;i<=5;i++) seed(`station0${i}_complete`,i===1?'1':'true');
  });
  await page.reload();
  const timer=page.locator('#race-elapsed'), finish=page.locator('#race-local-finish');
  await expect(timer).toBeVisible(); await expect(finish).toBeHidden();
  const before=await timer.textContent(); await expect(timer).not.toHaveText(before);
  await page.evaluate(() => {localStorage.setItem('nitzanim_v1_station06_complete','true');window.dispatchEvent(new Event('race:station-complete'));});
  await expect(timer).toBeHidden(); await expect(timer).toHaveText('');
  await expect(finish).toBeVisible(); await expect(finish).toContainText('6 מתוך 6 שמורות במכשיר');
  await expect(finish.getByRole('link')).toHaveAttribute('href','https://nitzanim-learning.github.io/nitzanim-race-hub/scoreboard.html');
  await expect(page.locator('[data-race-entry-summary]')).toContainText('6 מתוך 6 במכשיר');
  await page.reload(); await expect(finish).toBeVisible(); await expect(timer).toBeHidden();
  await page.evaluate(() => {localStorage.removeItem('nitzanim_v1_station06_complete');window.dispatchEvent(new Event('storage'));});
  await expect(timer).toBeVisible(); await expect(finish).toBeHidden();
});

test('fictional clarification exercise responds without uncovering the real diagram',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="architect"]').click();
  const drill=page.locator('#clarify-practice'), choices=drill.getByRole('button'), reply=drill.getByRole('status');
  const diagram=page.locator('#diagram'), toggle=page.locator('#diagram-toggle');
  await expect(reply).toBeHidden();
  await toggle.click(); await expect(diagram).toBeVisible();
  await drill.locator('summary').press('Enter'); await expect(diagram).toBeHidden();
  await expect(page.locator('#diagram-text-cells li')).toHaveCount(0);
  await choices.nth(2).click(); await expect(reply).toContainText('הצבע לא אומר');
  await choices.nth(0).press('Enter'); await expect(reply).toContainText('עדיין יש שני מקומות');
  await choices.nth(1).click(); await expect(reply).toContainText('השאלה מבחינה בין שני המקומות');
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed','true');
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed','false');
  await drill.screenshot({path:testInfo.outputPath('station-05-round15.png')});
  await toggle.click(); await expect(diagram).toBeVisible(); await expect(drill).not.toHaveAttribute('open','');
  await drill.locator('summary').click(); await expect(reply).toBeEmpty();
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#start')).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional listening sequence combines two spoken clues and resets without writes',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  const card=page.locator('#listening-order'), summary=card.locator(':scope > summary');
  const check=card.locator('#listening-check'), reply=card.locator('#listening-reply');
  const pick=key=>card.locator(`[data-order-choice="${key}"]`);
  await expect(page.locator('#roles-heading')).toBeFocused();
  await page.locator('#puzzle-shelf > summary').click();
  await summary.press('Enter'); await expect(card).toHaveAttribute('open',''); await expect(check).toBeDisabled();
  for(const clue of await card.locator(':scope > details:not(#listening-cards) > summary').all()) {
    await clue.press('Enter'); await expect(clue.locator('..')).toHaveAttribute('open','');
  }
  await expect(card.locator('details[open]')).toHaveCount(2);
  await pick('door').click(); await pick('bell').click(); await pick('light').click(); await check.click();
  await expect(reply).toContainText('בדקו שוב את הרמז הראשון');
  await pick('door').click(); await pick('door').click(); await check.click();
  await expect(reply).toContainText('בדקו שוב את הרמז השני');
  await pick('bell').press('Enter'); await expect(check).toBeDisabled();
  await pick('bell').click(); await check.click(); await expect(reply).toContainText('שני הרמזים מתאימים');
  await expect(card.locator('#listening-current')).toContainText('1. להדליק את האור');
  await card.screenshot({path:testInfo.outputPath('station-05-round16.png')});
  await summary.click(); await summary.press('Enter'); await expect(check).toBeDisabled();
  await expect(card.locator('details[open]')).toHaveCount(0); await expect(reply).toBeEmpty();
  await expect(page.locator('#start')).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional clue filter removes repeated information then combines two distinct clues',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  const puzzle=page.locator('#clue-filter'), summary=puzzle.locator(':scope > summary');
  const clues=puzzle.locator('[data-filter-word]'), check=puzzle.locator('#filter-check');
  const status=puzzle.locator('#filter-status'), guess=puzzle.locator('#filter-guess');
  await expect(page.locator('#roles-heading')).toBeFocused();
  await page.locator('#puzzle-shelf > summary').click();
  await summary.press('Enter'); await expect(puzzle).toHaveAttribute('open',''); await expect(check).toBeDisabled(); await expect(guess).toBeHidden();
  await clues.nth(0).click(); await clues.nth(1).click(); await check.click();
  await expect(status).toContainText('אלה שני רמזים שונים'); await expect(guess).toBeHidden();
  await clues.nth(2).click(); await expect(status).toContainText('כבר בחרתן שני רמזים');
  await clues.nth(1).press('Enter'); await clues.nth(3).click(); await check.click();
  await expect(status).toContainText('מחט וצפון'); await expect(guess).toBeVisible();
  await guess.getByRole('button',{name:'מפה'}).click(); await expect(guess.getByRole('status')).toContainText('אין בה מחט');
  await guess.getByRole('button',{name:'מצפן'}).press('Enter'); await expect(guess.getByRole('status')).toContainText('מחט של מצפן');
  await expect(guess.getByRole('button',{name:'מצפן'})).toHaveAttribute('aria-pressed','true');
  await page.mouse.move(4,4);
  await puzzle.screenshot({path:testInfo.outputPath('station-05-round17.png')});
  await summary.click(); await summary.press('Enter');
  await expect(check).toBeDisabled(); await expect(guess).toBeHidden();
  await expect(clues.nth(0)).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#start')).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional question budget needs two useful questions to identify one tag',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  await page.locator('#puzzle-shelf > summary').click();
  const game=page.locator('#question-budget'), summary=game.locator(':scope > summary');
  const ask=key=>game.locator(`[data-budget-ask="${key}"]`);
  const tags=game.locator('[data-budget-tag]'), result=game.getByRole('status'), reset=game.locator('#budget-reset');
  await summary.press('Enter'); await expect(game).toHaveAttribute('open',''); await expect(tags.first()).toBeDisabled();
  await ask('place').press('Enter'); await expect(result).toContainText('לא פסלה אף תג');
  await ask('shape').click(); await expect(result).toContainText('השתמשתן בשתי השאלות');
  await expect(ask('mark')).toBeDisabled(); await expect(reset).toBeFocused();
  await tags.nth(2).click(); await expect(result).toContainText('יש עוד תג מתאים');
  await reset.click(); await expect(ask('place')).toBeFocused();
  await ask('shape').click(); await expect(tags.first()).toBeDisabled();
  await ask('mark').click(); await expect(tags.nth(2)).toBeFocused(); await expect(tags.nth(3)).toBeDisabled();
  await tags.nth(2).press('Enter'); await expect(result).toContainText('מצאתן את המשולש עם הכוכב');
  await game.screenshot({path:testInfo.outputPath('station-05-round18.png')});
  await summary.click(); await summary.press('Enter');
  await expect(game.locator('#budget-count')).toContainText('4 תגים אפשריים');
  await expect(tags.nth(2)).toBeDisabled(); await expect(result).toBeEmpty();
  await expect(page.locator('#start')).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional question budget rotates three boards with different useful questions',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  await page.locator('#puzzle-shelf > summary').click();
  const game=page.locator('#question-budget'), summary=game.locator(':scope > summary');
  const ask=key=>game.locator(`[data-budget-ask="${key}"]`);
  const next=game.locator('#budget-next'), reset=game.locator('#budget-reset');
  const tags=game.locator('[data-budget-tag]'), status=game.getByRole('status'), index=game.locator('#budget-round');
  await summary.press('Enter'); await expect(index).toHaveText('חידה 1 מתוך 3'); await expect(next).toBeHidden();
  await ask('shape').click(); await expect(status).toContainText('פסלה 2 תגים');
  await ask('mark').click(); await tags.nth(2).click(); await next.press('Enter');
  await expect(index).toHaveText('חידה 2 מתוך 3'); await expect(next).toBeHidden();
  await ask('shape').click(); await expect(status).toContainText('לא פסלה אף תג');
  await ask('place').click(); await expect(status).toContainText('השתמשתן בשתי השאלות');
  await reset.click(); await expect(index).toHaveText('חידה 2 מתוך 3');
  await ask('place').click(); await expect(status).toContainText('פסלה 2 תגים');
  await ask('mark').click(); await tags.nth(3).click();
  await expect(status).toContainText('משולש עם ירח בקופסה ב׳'); await expect(next).toBeVisible();
  await game.screenshot({path:testInfo.outputPath('station-05-round19.png')});
  await next.click(); await expect(index).toHaveText('חידה 3 מתוך 3');
  await ask('mark').click(); await expect(status).toContainText('לא פסלה אף תג'); await reset.click();
  await ask('shape').click(); await ask('place').click(); await tags.nth(1).click();
  await expect(next).toHaveText('לחידה הראשונה'); await next.click(); await expect(index).toHaveText('חידה 1 מתוך 3');
  await summary.click(); await summary.press('Enter'); await expect(index).toHaveText('חידה 1 מתוך 3');
  expect(posts).toEqual([]);
});

test('optional puzzle shelf keeps the main activity visible and preserves an open puzzle',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  const shelf=page.locator('#puzzle-shelf'), summary=shelf.locator(':scope > summary');
  const game=shelf.locator('#question-budget'), check=page.locator('#decision-check > summary'), start=page.locator('#start');
  await expect(check).toBeVisible(); await expect(start).toBeVisible(); await expect(start).toBeEnabled();
  await expect(game).toBeHidden(); await summary.press('Enter'); await expect(shelf).toHaveAttribute('open','');
  expect(await shelf.locator(':scope > details').evaluateAll(cards=>cards.map(card=>card.id))).toEqual(['listening-order','clue-bounds','clue-filter','question-budget']);
  await shelf.screenshot({path:testInfo.outputPath('station-05-round20.png')});
  await game.locator('summary').click(); await game.locator('[data-budget-ask=shape]').click();
  await expect(game.locator('#budget-count')).toContainText('2 תגים אפשריים');
  await summary.click(); await expect(game).toBeHidden(); await expect(check).toBeVisible();
  await summary.press('Space'); await expect(game).toHaveAttribute('open','');
  await expect(game.locator('#budget-count')).toContainText('2 תגים אפשריים');
  await expect(start).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional perspective puzzle mirrors the endpoint and protects the real diagram',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="architect"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  const toggle=page.locator('#diagram-toggle'), diagram=page.locator('#diagram');
  const game=page.locator('#perspective-practice'), summary=game.locator(':scope > summary');
  const cells=game.locator('#perspective-board button'), result=game.locator('#perspective-reply');
  await toggle.click(); await expect(diagram).toBeVisible();
  await summary.press('Enter'); await expect(game).toHaveAttribute('open','');
  await expect(diagram).toBeHidden(); await expect(diagram.locator(':scope > *')).toHaveCount(0);
  await expect(cells.nth(4)).toBeDisabled();
  await cells.nth(2).click(); await expect(result).toContainText('מנקודת המבט של הקוראת השנייה');
  await cells.nth(6).press('Enter'); await expect(result).toContainText('בדיוק');
  await game.locator('[data-seat-view=near]').click(); await expect(result).toBeEmpty();
  await expect(cells.nth(6)).toHaveAttribute('aria-pressed','false');
  await cells.nth(2).click(); await expect(result).toContainText('בדיוק');
  await game.evaluate(node=>node.scrollIntoView({block:'center'}));
  await game.screenshot({path:testInfo.outputPath('station-05-round21.png')});
  await toggle.click(); await expect(diagram).toBeVisible(); await expect(game).not.toHaveAttribute('open','');
  await summary.click(); await expect(result).toBeEmpty(); await expect(diagram).toBeHidden();
  await expect(page.locator('#start')).toBeEnabled(); expect(posts).toEqual([]);
});

test('optional check-back distinguishes the route from the same endpoint',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="architect"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  const game=page.locator('#perspective-practice'); await game.locator(':scope > summary').click();
  const cells=game.locator('#perspective-board button'), task=game.locator('#checkback-practice');
  const feedback=task.getByRole('status');
  await expect(task).toBeHidden(); await cells.nth(2).click(); await expect(task).toBeHidden();
  await cells.nth(6).click(); await expect(task).toBeVisible();
  await task.locator('[data-checkback=turn]').press('Enter'); await expect(feedback).toContainText('הסדר התהפך');
  await task.locator('[data-checkback=forward]').click(); await expect(feedback).toContainText('שחזרתן את סדר הצעדים');
  await task.evaluate(el=>el.scrollIntoView({block:'center'}));
  await task.screenshot({path:testInfo.outputPath('station-05-round22.png')});
  await game.locator('[data-seat-view=near]').click(); await expect(task).toBeHidden();
  await cells.nth(2).click(); await expect(task).toBeVisible(); await expect(feedback).toBeEmpty();
  await page.locator('#diagram-toggle').click(); await expect(task).toBeHidden();
  expect(posts).toEqual([]);
});

test('optional check-back shows the intermediate square for both orders and seats',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="architect"]').click();
  await expect(page.locator('#roles-heading')).toBeFocused();
  const game=page.locator('#perspective-practice'); await game.locator(':scope > summary').press('Enter');
  const cells=game.locator('#perspective-board button'), mark=game.locator('[data-route-step]');
  const confirm=game.locator('#checkback-practice'), step=confirm.locator('#checkback-step');
  await cells.nth(6).click(); await confirm.locator('[data-checkback=turn]').click();
  await expect(mark).toHaveText('4'); await expect(step).toContainText('במשבצת 4');
  await confirm.locator('[data-checkback=forward]').click(); await expect(mark).toHaveText('8');
  await expect(cells.nth(6)).toHaveAttribute('aria-pressed','true');
  await game.locator('[data-seat-view=near]').click(); await expect(mark).toHaveCount(0); await expect(step).toBeEmpty();
  await cells.nth(2).click(); await confirm.locator('[data-checkback=forward]').click(); await expect(mark).toHaveText('2');
  await confirm.locator('[data-checkback=turn]').click(); await expect(mark).toHaveText('6');
  await game.evaluate(el=>el.scrollIntoView({block:'center'})); await game.screenshot({path:testInfo.outputPath('station-05-round23.png')});
  await page.locator('#diagram-toggle').click(); await expect(mark).toHaveCount(0); expect(posts).toEqual([]);
});

test('optional decision check offers spoken revision prompts only after a twist',async({page},testInfo)=>{
  await page.clock.install(); await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  await page.locator('#draw').click(); const title=await page.locator('#dilemma-title').textContent();
  const choice=page.locator('#decision-check'), revision=page.locator('#decision-revision');
  await choice.locator(':scope > summary').click(); await expect(revision).toBeHidden();
  await page.locator('#start').click(); await page.clock.fastForward(66_000); await page.locator('#rotate-roles').click();
  await expect(page.locator('#dilemma-title')).toHaveText(title); await expect(page.locator('#twist')).toBeVisible();
  await expect(revision).toBeVisible(); await expect(revision).toContainText('או עברו');
  const prompts=revision.locator('details');
  await prompts.first().locator('summary').press('Enter'); await expect(prompts.first().locator('p')).toBeVisible();
  await prompts.last().locator('summary').click(); await expect(prompts.last().locator('p')).toBeVisible();
  await expect(choice.locator('input,textarea')).toHaveCount(0);
  const previous=await page.locator('#clock').textContent(); await page.clock.fastForward(3_000); await expect(page.locator('#clock')).not.toHaveText(previous);
  await revision.screenshot({path:testInfo.outputPath('station-05-round24.png')});
  await page.reload();await exposeOptionalShelf(page); await choice.locator(':scope > summary').click(); await expect(revision).toBeVisible();
  await expect(revision.locator('details[open]')).toHaveCount(0); expect(posts).toEqual([]);
});

test('optional four-card listening round combines relative and adjacent clues',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  const shelf=page.locator('#puzzle-shelf'); await shelf.locator(':scope > summary').click();
  const order=shelf.locator('#listening-order'); await order.locator(':scope > summary').click();
  const cards=order.locator('#listening-cards'); await expect(cards).toBeHidden();
  for(const key of ['light','door','bell']) await order.locator(`[data-order-choice=${key}]`).click();
  await order.locator('#listening-check').click(); await cards.locator(':scope > summary').click();
  const check=cards.locator('#card-order-check'), reply=cards.locator('#card-order-reply');
  const select=async list=>{for(const key of list) await cards.locator(`[data-card-order=${key}]`).click();};
  await expect(check).toBeDisabled(); await cards.locator('details summary').first().press('Enter');
  await select(['tree','star','cloud','moon']); await check.click(); await expect(reply).toContainText('הירח לא יכול להיות בקצה');
  await select(['tree','star','cloud','moon','tree','moon','star','cloud']); await check.press('Enter');
  await expect(reply).toContainText('כל הרמזים מתאימים'); await expect(cards.locator('#card-order-current')).toContainText('2. ירח');
  await cards.screenshot({path:testInfo.outputPath('station-05-round25.png')});
  await order.locator(':scope > summary').click(); await order.locator(':scope > summary').click(); await expect(cards).toBeHidden();
  expect(posts).toEqual([]);
});

test('optional listening claims distinguish always sometimes and never',async({page},testInfo)=>{
  await open(page);
  await exposeOptionalShelf(page); await page.locator('[data-mode="circle"]').click();
  const shelf=page.locator('#puzzle-shelf'); await shelf.locator(':scope > summary').click();
  const card=shelf.locator('#clue-bounds'); await card.locator(':scope > summary').press('Enter');
  const reply=card.locator('#clue-bounds-status'), next=card.locator('#clue-bounds-next');
  const choose=key=>card.locator(`[data-clue-bounds=${key}]`);
  await expect(card.locator('#clue-bounds-step')).toHaveText('טענה 1 מתוך 3');
  await choose('sometimes').click(); await expect(reply).toContainText('שני סדרים'); await expect(next).toBeHidden();
  await choose('always').press('Enter'); await expect(reply).toContainText('בדיוק מה שנאמר'); await expect(next).toBeFocused(); await next.press('Enter');
  await choose('sometimes').click(); await expect(reply).toContainText('פנס, עלה, טיפה'); await expect(reply).toContainText('עלה, טיפה, פנס');
  await card.screenshot({path:testInfo.outputPath('station-05-round26.png')});
  await next.click(); await choose('never').click(); await expect(reply).toContainText('לא נשאר מקום');
  await next.click(); await expect(card.locator('#clue-bounds-step')).toHaveText('טענה 1 מתוך 3');
  await choose('always').click(); await next.click();
  await shelf.locator(':scope > summary').click(); await shelf.locator(':scope > summary').click();
  await expect(card.locator(':scope > summary')).toBeVisible(); await card.locator(':scope > summary').click();
  await expect(card.locator('#clue-bounds-step')).toHaveText('טענה 1 מתוך 3'); await expect(next).toBeHidden();
  await expect(card.locator('input,textarea')).toHaveCount(0); expect(posts).toEqual([]);
});

test('optional revoicing checks the full request and asks the speaker to confirm',async({page},testInfo)=>{
  await page.addInitScript(()=>{
    localStorage.setItem('nitzanim_v1_team_name','צוות בדיקת שיקוף');
    localStorage.setItem('nitzanim_v1_hub_registered_team','צוות בדיקת שיקוף');
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const practice=page.locator('#practice-05'); await expect(practice).toBeHidden();
  await longPress(page); await page.locator('#staff-pin').fill(facilitatorPin);
  await page.locator('#staff-form button[type=submit]').click(); await page.locator('#staff-release').click();
  await expect(practice).toBeVisible(); await expect.poll(()=>posts.length).toBe(1);
  await practice.locator(':scope > summary').click();
  const card=practice.locator('#practice-revoice'), second=card.locator('#revoice-check');
  const storage=await page.evaluate(()=>JSON.stringify(localStorage));
  await card.locator(':scope > summary').press('Enter'); await expect(second).toBeHidden();
  await card.locator('[data-revoice=changed]').click();
  await expect(card.locator('#revoice-response')).toContainText('הדמות ביקשה לעזור'); await expect(second).toBeHidden();
  await card.locator('[data-revoice=faithful]').press('Enter'); await expect(second).toBeVisible();
  await second.locator('[data-revoice-check=order]').click(); await expect(second.getByRole('status')).toContainText('זו החלטה עבורה');
  await second.locator('[data-revoice-check=ask]').click(); await expect(second.getByRole('status')).toContainText('מקום לאשר, לתקן או לא לענות');
  await expect(page.locator('#station-toast')).toBeHidden();
  const audit=await new AxeBuilder({page}).include('#practice-revoice').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await card.screenshot({path:testInfo.outputPath('station-05-round27.png')});
  await practice.locator('[data-practice-skip]').click(); await practice.locator(':scope > summary').click();
  await expect(card).not.toHaveAttribute('open',''); await card.locator(':scope > summary').click();
  await expect(second).toBeHidden(); await expect(card.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(storage); expect(posts).toHaveLength(1);
});

test('optional split clues hides the other card and uses both answers',async({page},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');
  await outer.click();
  const puzzle=practice.locator('#practice-split-clues'), inner=puzzle.locator(':scope > summary');
  await inner.press('Enter');
  const one=puzzle.locator('[data-split-clue=a]'), two=puzzle.locator('[data-split-clue=b]');
  const answers=puzzle.locator('#split-clue-answers'), feedback=puzzle.locator('#split-clue-feedback');
  const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
  await one.locator('summary').press('Enter');
  await expect(one.locator('p')).toBeVisible(); await expect(two.locator('p')).toBeHidden(); await expect(answers).toBeHidden();
  await two.locator('summary').press('Enter');
  await expect(two.locator('p')).toBeVisible(); await expect(one.locator('p')).toBeHidden(); await expect(answers).toBeVisible();
  await one.locator('summary').click(); await expect(two.locator('p')).toBeHidden();
  await one.locator('summary').click(); await expect(one.locator('p')).toBeHidden();
  for(const [choice,text] of [['striped-square','שני הפרטים לא מתאימים'],['plain-square','כתוב עיגול'],['striped-circle','המעטפה חלקה'],['plain-circle','חלקה לפי כרטיס א׳, ועיגול לפי כרטיס ב׳']]){
    const button=answers.locator(`[data-split-envelope=${choice}]`);
    await button.press('Enter'); await expect(button).toHaveAttribute('aria-pressed','true');
    await expect(answers.locator('[aria-pressed=true]')).toHaveCount(1); await expect(feedback).toContainText(text);
  }
  await expect(puzzle.locator('input,textarea')).toHaveCount(0);
  const audit=await new AxeBuilder({page}).include('#practice-split-clues').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await puzzle.screenshot({path:testInfo.outputPath('station-05-round28.png')});
  await practice.locator('[data-practice-skip]').click(); await outer.click(); await inner.click();
  await expect(one.locator('p')).toBeHidden(); await expect(two.locator('p')).toBeHidden(); await expect(answers).toBeHidden();
  await expect(answers.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(snapshot); expect(posts).toEqual([]);
});

test('optional two detail clarification works in either order and rejects assumptions',async({page},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');
  await outer.click();
  const puzzle=practice.locator('#practice-clarify'), inner=puzzle.locator(':scope > summary');
  await inner.press('Enter');
  const plans=puzzle.locator('#practice-clarify-plans'), reply=puzzle.locator('#practice-clarify-reply');
  const result=puzzle.locator('#practice-clarify-result');
  const question=key=>puzzle.locator(`[data-clarify=${key}]`);
  const fact=key=>puzzle.locator(`#practice-clarify-${key}`);
  const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
  await question('assume').click(); await expect(reply).toContainText('זה ניחוש');
  await question('color').press('Enter'); await expect(reply).toContainText('הצבע לא עוזר');
  await expect(fact('board')).toHaveText('עוד לא ידוע'); await expect(fact('break')).toHaveText('עוד לא ידוע');
  for(const order of [['board','break'],['break','board']]){
    const [first,second]=order;
    await question(first).press('Enter'); await expect(fact(first)).not.toHaveText('עוד לא ידוע');
    await expect(fact(second)).toHaveText('עוד לא ידוע'); await expect(plans).toBeHidden();
    await question(second).press('Enter'); await expect(plans).toBeVisible();
    await expect(fact('board')).toHaveText('לוח הספרייה'); await expect(fact('break')).toHaveText('הפסקת האוכל');
    for(const [action,text] of [['entrance','אבל הדמות אמרה לוח הספרייה'],['morning','אבל הדמות אמרה אחרי הפסקת האוכל'],['match','התוכנית מתאימה גם ללוח וגם להפסקה']]){
      await plans.locator(`[data-clarify-plan=${action}]`).press('Enter'); await expect(result).toContainText(text);
    }
    if(first==='break'){
      const audit=await new AxeBuilder({page}).include('#practice-clarify').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      expect(audit.violations.map(issue=>issue.id)).toEqual([]);
      await puzzle.screenshot({path:testInfo.outputPath('station-05-round29.png')});
    }
    await practice.locator('[data-practice-skip]').click(); await outer.click(); await inner.click();
    await expect(plans).toBeHidden(); await expect(fact('board')).toHaveText('עוד לא ידוע');
    await expect(fact('break')).toHaveText('עוד לא ידוע'); await expect(plans.locator('[aria-pressed=true]')).toHaveCount(0);
  }
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(snapshot); expect(posts).toEqual([]);
});

test('optional support changes from listening to thinking together and resets',async({page},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'}); await open(page);
  const practice=page.locator('#practice-05'); await practice.locator(':scope > summary').click();
  const puzzle=practice.locator('#practice-support'); await puzzle.locator(':scope > summary').press('Enter');
  const next=puzzle.locator('#practice-support-next'), reply=puzzle.locator('#practice-support-first');
  const outcome=puzzle.locator('#practice-support-result');
  const first=key=>puzzle.locator(`[data-support-first=${key}]`);
  const second=key=>next.locator(`[data-support-next=${key}]`);
  const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
  await first('fix').click(); await expect(reply).toContainText('ביקשה קודם לספר'); await expect(next).toBeHidden();
  await first('dismiss').press('Enter'); await expect(reply).toContainText('לאכזבה'); await expect(next).toBeHidden();
  await first('listen').press('Enter'); await expect(next).toBeVisible(); await expect(reply).toContainText('כמו שביקשה');
  for(const [key,text] of [['take','פתרון במקומה'],['delay','כבר הקשבת'],['together','בלי להחליט בשבילה']]){
    await second(key).press('Enter'); await expect(outcome).toContainText(text);
  }
  const audit=await new AxeBuilder({page}).include('#practice-support').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await puzzle.screenshot({path:testInfo.outputPath('station-05-round30.png')});
  await first('fix').press('Enter'); await expect(next).toBeHidden(); await expect(outcome).toBeEmpty();
  await first('listen').press('Enter'); await second('together').press('Enter');
  await practice.locator('[data-practice-skip]').click(); await practice.locator(':scope > summary').click();
  await puzzle.locator(':scope > summary').click(); await expect(puzzle.locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(next).toBeHidden(); await expect(reply).toBeEmpty();
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(snapshot); expect(posts).toEqual([]);
});

test('optional speaking turns returns only to the character who asked',async({page},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'}); await open(page);
  const practice=page.locator('#practice-05'); await practice.locator(':scope > summary').click();
  const puzzle=practice.locator('#practice-turns'); await puzzle.locator(':scope > summary').press('Enter');
  const first=puzzle.locator('#turns-now-note'), phase=puzzle.locator('#turns-return');
  const later=puzzle.locator('#turns-later'), last=puzzle.locator('#turns-end-note');
  const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
  for(const [key,text] of [['insist','אין צורך'],['forget','שתזמינו אותה שוב']]){
    await puzzle.locator(`[data-turns-now=${key}]`).press('Enter'); await expect(first).toContainText(text); await expect(phase).toBeHidden();
  }
  await puzzle.locator('[data-turns-now=ready]').click(); await expect(phase).toBeVisible(); await expect(later).toHaveText('קיבלה הזמנה בסוף');
  await phase.locator('[data-turns-end=force]').press('Enter'); await expect(last).toContainText('לא חובה');
  await phase.locator('[data-turns-end=leave]').press('Enter'); await expect(last).toContainText('הבחירה שלה לוותר'); await expect(later).toHaveText('בחרה לוותר');
  const audit=await new AxeBuilder({page}).include('#practice-turns').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]); await puzzle.screenshot({path:testInfo.outputPath('station-05-round31.png')});
  await practice.locator('[data-practice-skip]').click(); await practice.locator(':scope > summary').click();
  await puzzle.locator(':scope > summary').click(); await expect(phase).toBeHidden(); await expect(later).toContainText('תשאלו אותי בסוף');
  await expect(puzzle.locator('[aria-pressed=true]')).toHaveCount(0); await expect(last).toBeEmpty();
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(snapshot); expect(posts).toEqual([]);
});

test('optional exercise picker opens all nine goals only when activated',async({page,context},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'}); await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary'); await outer.click();
  const picker=practice.locator('#practice-picker'), select=picker.locator('select'), openButton=picker.locator('button');
  const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(openButton).toBeDisabled();
  const support=practice.locator('#practice-support'), supportSummary=support.locator(':scope > summary');
  await select.selectOption('practice-support');
  await picker.screenshot({path:testInfo.outputPath('station-05-round32.png')});
  if(testInfo.project.use.hasTouch)await openButton.tap();
  else await openButton.click();
  await expect(supportSummary).toBeFocused();
  await page.screenshot({path:testInfo.outputPath('station-05-round32-target.png')});
  await supportSummary.click();
  for(const id of ['practice-revoice','practice-split-clues','practice-clarify','practice-support','practice-turns','practice-repair','practice-group-plan','practice-evidence','practice-permission']){
    const current=practice.locator(`#${id}`), summary=current.locator(':scope > summary');
    await select.selectOption(id); await expect(current).not.toHaveAttribute('open','');
    await expect(summary).not.toBeFocused(); await openButton.press('Enter');
    await expect(current).toHaveAttribute('open',''); await expect(summary).toBeFocused();
    const rect=await summary.boundingBox(), map=await page.locator('body > .race-return-map').boundingBox();
    expect(rect.y).toBeGreaterThanOrEqual(0); expect(rect.y+rect.height).toBeLessThanOrEqual(map.y);
  }
  await support.locator('[data-support-first=listen]').click(); await expect(support.locator('#practice-support-next')).toBeVisible();
  await select.selectOption('practice-support'); await openButton.click();
  await expect(support.locator('#practice-support-next')).toBeVisible();
  const audit=await new AxeBuilder({page}).include('#practice-picker').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>[issue.id,issue.nodes.map(node=>[node.target,node.failureSummary])])).toEqual([]);
  await practice.locator('[data-practice-skip]').click(); await outer.click();
  await expect(select).toHaveValue(''); await expect(openButton).toBeDisabled(); await expect(support).not.toHaveAttribute('open','');
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(snapshot); expect(posts).toEqual([]);
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller && await caches.match('./js/race-practice.js')));
  await context.setOffline(true); await page.reload(); await outer.click();
  await select.selectOption('practice-turns'); await openButton.click();
  await expect(practice.locator('#practice-turns > summary')).toBeFocused();
  await expect(practice.locator('#practice-turns')).toHaveAttribute('open','');
});

test('optional repair line names the interruption and returns the turn without pressure',async({page,context},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');await outer.click();
  const puzzle=practice.locator('#practice-repair'), heading=puzzle.locator(':scope > summary');await heading.click();
  const preview=puzzle.locator('#repair-preview'), line=puzzle.locator('#repair-line'), feedback=puzzle.locator('#repair-feedback');
  const ack=id=>puzzle.locator(`[data-repair-ack=${id}]`), turn=id=>puzzle.locator(`[data-repair-turn=${id}]`);
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(preview).toBeHidden(); await turn('demand').press('Enter');
  await expect(preview).toBeHidden(); await expect(feedback).toContainText('בלי לחייב אותה'); await expect(feedback).toContainText('מה מאיה אומרת');
  await ack('explain').click(); await expect(line).toContainText('רק רציתי'); await expect(feedback).toContainText('עוד לא אומרת');
  await ack('own').click(); await expect(line).toContainText('קטעתי אותך'); await expect(turn('demand')).toHaveAttribute('aria-pressed','true');
  if(testInfo.project.use.hasTouch)await turn('offer').tap(); else await turn('offer').press('Enter');
  await expect(line).toHaveText('קטעתי אותך באמצע. סליחה. אם תרצי, תמשיכי. אני מקשיבה.');
  await expect(feedback).toContainText('היא לא חייבת לענות');
  const area=await feedback.boundingBox(), map=await page.locator('body > .race-return-map').boundingBox();
  expect(area.y+area.height).toBeLessThanOrEqual(map.y);
  const audit=await new AxeBuilder({page}).include('#practice-repair').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await puzzle.screenshot({path:testInfo.outputPath('station-05-round33.png')});
  await practice.locator('[data-practice-skip]').click(); await outer.click(); await heading.click();
  await expect(preview).toBeHidden(); await expect(puzzle.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved); expect(posts).toEqual([]);
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller && await caches.match('./js/race-practice.js')));
  await context.setOffline(true); await page.reload(); await outer.click(); await heading.click();
  await ack('own').click(); await turn('offer').click(); await expect(preview).toBeVisible();
});

test('optional group proposal considers a concern before checking the revised idea',async({page,context},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');await outer.click();
  const puzzle=practice.locator('#practice-group-plan'), heading=puzzle.locator(':scope > summary');await heading.click();
  const next=puzzle.locator('#group-plan-next'), reply=puzzle.locator('#group-plan-ask-note'), result=puzzle.locator('#group-plan-choice-note');
  const ask=id=>puzzle.locator(`[data-group-ask=${id}]`), choice=id=>puzzle.locator(`[data-group-choice=${id}]`);
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(next).toBeHidden();await ask('vote').press('Enter');await expect(next).toBeHidden();
  await expect(reply).toContainText('זה לא אומר מה ליה חושבת');
  if(testInfo.project.use.hasTouch)await ask('invite').tap();else await ask('invite').press('Enter');
  await expect(reply).toContainText('להשאיר את המעבר פנוי');await expect(next).toBeVisible();
  await choice('middle').click();await expect(result).toContainText('עדיין מפריע למעבר');
  await choice('hide').click();await expect(result).toContainText('קשה לראות את השלט');
  await choice('wall').click();await expect(result).toContainText('זו הצעה, עוד לא החלטה');
  const area=await result.boundingBox(), map=await page.locator('body > .race-return-map').boundingBox();
  expect(area.y+area.height).toBeLessThanOrEqual(map.y);
  const audit=await new AxeBuilder({page}).include('#practice-group-plan').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await puzzle.screenshot({path:testInfo.outputPath('station-05-round34.png')});
  await ask('vote').click();await expect(next).toBeHidden();await ask('invite').click();await expect(result).toBeEmpty();
  await practice.locator('[data-practice-skip]').click();await outer.click();await heading.click();
  await expect(next).toBeHidden();await expect(puzzle.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);expect(posts).toEqual([]);
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await outer.click();await heading.click();
  await ask('invite').click();await choice('wall').click();await expect(result).toContainText('נשאר משהו שלא הבאנו בחשבון');
});

test('optional evidence sort keeps two possible motives separate from what was seen',async({page,context},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');await outer.click();
  const panel=practice.locator('#practice-evidence'), heading=panel.locator(':scope > summary');await heading.click();
  const check=panel.locator('#evidence-check'), count=panel.locator('#evidence-count'), feedback=panel.locator('#evidence-feedback');
  const cards=panel.locator('[data-evidence-card]'), pick=(i,value)=>cards.nth(i).locator(`[data-evidence-answer=${value}]`);
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));await expect(check).toBeDisabled();
  await pick(0,'seen').press('Enter');await pick(1,'seen').click();await expect(count).toHaveText('2 מתוך 3');await expect(check).toBeDisabled();
  await pick(2,'guess').click();await expect(count).toHaveText('3 מתוך 3');
  if(testInfo.project.use.hasTouch)await check.tap();else await check.press('Enter');
  await expect(feedback).toContainText('2 מתוך 3 מתאימים');
  await expect(cards.first().locator('.evidence-card-result')).toContainText('כדאי לשנות');
  await expect(cards.last().locator('.evidence-card-result')).toContainText('מתאים');
  await pick(0,'guess').click();await expect(feedback).toBeEmpty();await expect(pick(0,'seen')).toHaveAttribute('aria-pressed','false');
  await expect(pick(0,'guess')).toHaveAttribute('aria-pressed','true');
  await check.click();await expect(feedback).toContainText('הדף עבר ליד החלון. עוד לא ידוע למה');
  const message=await feedback.boundingBox(), map=await page.locator('body > .race-return-map').boundingBox();
  expect(message.y+message.height).toBeLessThanOrEqual(map.y);
  const audit=await new AxeBuilder({page}).include('#practice-evidence').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>issue.id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round35.png')});
  await practice.locator('[data-practice-skip]').click();await outer.click();await heading.click();
  await expect(check).toBeDisabled();await expect(count).toHaveText('0 מתוך 3');
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);expect(posts).toEqual([]);
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await outer.click();await heading.click();
  await pick(0,'guess').click();await pick(1,'seen').click();await pick(2,'guess').click();await check.click();
  await expect(feedback).toContainText('שני ההסברים אפשריים');
});

test('optional permission preview distinguishes a new audience from adding the name',async({page,context},testInfo)=>{
  await page.addInitScript(team=>localStorage.setItem(`nitzanim_v1_station05_team_${team}`,JSON.stringify({pass:'activity'})),time);
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  const practice=page.locator('#practice-05'), outer=practice.locator(':scope > summary');await outer.click();
  const panel=practice.locator('#practice-permission'), heading=panel.locator(':scope > summary');await heading.click();
  const preview=panel.locator('.permission-preview'), message=panel.locator('#permission-message'), note=panel.locator('#permission-note');
  const pick=(kind,id)=>panel.locator(`[data-permission-${kind}=${id}]`);
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(preview).toBeHidden();await pick('detail','name').press('Enter');await expect(preview).toBeHidden();
  if(testInfo.project.use.hasTouch)await pick('audience','class').tap();else await pick('audience','class').press('Enter');
  await expect(preview).toBeVisible();await expect(message).toContainText('דנה');await expect(note).toContainText('השאירו רק את הרעיון');
  await pick('audience','other').click();await expect(note).toContainText('גם הכיתה וגם השם');
  await pick('detail','idea').click();await expect(message).not.toContainText('דנה');await expect(note).toContainText('שאלו אותה לפני שמשתפות כיתה אחרת');
  await pick('audience','class').click();await expect(note).toContainText('זה מתאים למה שדנה ביקשה');
  const area=await note.boundingBox(), map=await page.locator('body > .race-return-map').boundingBox();
  expect(area.y+area.height).toBeLessThanOrEqual(map.y);
  const audit=await new AxeBuilder({page}).include('#practice-permission').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(issue=>[issue.id,issue.nodes.map(node=>[node.target,node.failureSummary])])).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round36.png')});
  await practice.locator('[data-practice-skip]').click();await outer.click();await heading.click();
  await expect(preview).toBeHidden();await expect(panel.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);expect(posts).toEqual([]);
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await outer.click();await heading.click();
  await pick('audience','other').click();await pick('detail','idea').click();await expect(note).toContainText('שאלו אותה');
});

test('optional coding handoff gives one spoken example without changing the finish checklist', async ({page,context},testInfo) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const panel=page.locator('#coding-handoff'), summary=panel.locator(':scope > summary');
  await expect(panel).toBeHidden();
  const toWrap=async()=>{await page.locator('[data-mode="circle"]').click();await page.locator('#open-wrapup').click();};
  await toWrap();await page.locator('#station-05-extras > summary').click();await expect(summary).toBeVisible();
  const unlock=page.locator('#unlock'), checked=page.locator('#checklist input:checked');
  await expect(unlock).toBeDisabled();await expect(checked).toHaveCount(0);
  await summary.click();const tip=panel.getByRole('status');await expect(tip).toBeHidden();
  const select=key=>panel.locator(`[data-handoff=${key}]`);
  if(testInfo.project.use.hasTouch)await select('start').tap();else await select('start').press('Enter');
  await expect(tip).toContainText('אחת מקלידה');
  await select('stuck').click();await expect(tip).toContainText('שינוי אחד בכל פעם');
  await select('two').click();await expect(tip).toContainText('על אותה דוגמה');
  await expect(select('start')).toHaveAttribute('aria-pressed','false');
  await expect(select('two')).toHaveAttribute('aria-pressed','true');
  await expect(checked).toHaveCount(0);await expect(unlock).toBeDisabled();
  expect(await page.evaluate(key=>localStorage.getItem(key),completionKey)).toBeNull();expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#coding-handoff').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round37.png')});
  await summary.click();await summary.click();await expect(tip).toBeHidden();
  await expect(select('two')).toHaveAttribute('aria-pressed','false');
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();
  await expect(page.locator('#station-splash')).toBeHidden();
  if(!await page.locator('#station-05-extras > summary').isVisible())await page.locator('#open-wrapup').click();
  await page.locator('#station-05-extras > summary').click();await summary.click();await select('stuck').click();await expect(tip).toContainText('שינוי אחד בכל פעם');
});

test('optional ways to participate support speaking, pointing, paper and passing',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#team-voice-modes'), summary=panel.locator(':scope > summary');
  await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await expect(summary).toBeVisible();
  const start=page.locator('#start'), clock=page.locator('#clock');
  const before=await clock.textContent();await expect(start).toBeEnabled();
  const state=await page.evaluate(()=>JSON.stringify(localStorage));
  await summary.click();const tip=panel.getByRole('status');await expect(tip).toBeHidden();
  for(const [key,words] of [['say','משפט אחד'],['point','על אפשרות במסך'],['paper','על דף'],['pass','בלי לבקש הסבר']]){
    const choice=panel.locator(`[data-voice-mode=${key}]`);
    if(testInfo.project.use.hasTouch)await choice.tap();else await choice.press('Enter');
    await expect(choice).toHaveAttribute('aria-pressed','true');await expect(tip).toContainText(words);
    await expect(panel.locator('[aria-pressed=true]')).toHaveCount(1);
  }
  await expect(start).toBeEnabled();await expect(clock).toHaveText(before.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(state);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#team-voice-modes').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round38.png')});
  await summary.click();await summary.click();await expect(tip).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await panel.locator('[data-voice-mode=pass]').click();await expect(tip).toContainText('בלי לבקש הסבר');
});

test('optional same criterion compares both proposals without changing the round',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#shared-criteria'),summary=panel.locator(':scope > summary');await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const result=panel.locator('#shared-criteria-results'),note=panel.getByRole('status');await expect(result).toBeHidden();
  const start=page.locator('#start'),clock=page.locator('#clock');const before=await clock.textContent();
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  const time=panel.locator('[data-shared-criterion=time]'),tools=panel.locator('[data-shared-criterion=tools]');
  if(testInfo.project.use.hasTouch)await time.tap();else await time.press('Enter');
  await expect(panel.locator('#criterion-paper')).toContainText('לא מתאים');
  await expect(panel.locator('#criterion-board')).toContainText('מתאים: השלט');
  await expect(note).toContainText('רק הלוח מתאים');
  await tools.click();await expect(time).toHaveAttribute('aria-pressed','false');
  await expect(panel.locator('#criterion-paper')).toContainText('מתאים: הדף');
  await expect(panel.locator('#criterion-board')).toContainText('לא מתאים');
  await expect(note).toContainText('רק הדף מתאים');
  await expect(start).toBeEnabled();await expect(clock).toHaveText(before.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#shared-criteria').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round39.png')});
  await summary.click();await summary.click();await expect(result).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await time.click();await expect(note).toContainText('רק הלוח מתאים');
});

test('optional sign check uses a fictional next action rather than yes or no',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#sign-check'),summary=panel.locator(':scope > summary');await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const reply=panel.getByRole('status'),revision=panel.locator('#sign-check-revision');await expect(revision).toBeHidden();
  const start=page.locator('#start'),clock=page.locator('#clock');const before=await clock.textContent();
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  const clear=panel.locator('[data-sign-question=clear]'),action=panel.locator('[data-sign-question=action]');
  if(testInfo.project.use.hasTouch)await clear.tap();else await clear.press('Enter');
  await expect(reply).toContainText('עדיין אי אפשר לדעת');await expect(revision).toBeHidden();
  await action.click();await expect(clear).toHaveAttribute('aria-pressed','false');
  await expect(reply).toContainText('אני לא יודעת איפה להשאיר');await expect(revision).toContainText('בתיבה משמאל');
  await expect(start).toBeEnabled();await expect(clock).toHaveText(before.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#sign-check').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round40.png')});
  await summary.click();await summary.click();await expect(revision).toBeHidden();await expect(action).toHaveAttribute('aria-pressed','false');
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await action.click();await expect(revision).toContainText('בתיבה משמאל');
});

test('optional feedback pair joins an observation with an actionable suggestion',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);await page.locator('[data-mode="circle"]').click();
  const panel=page.locator('#feedback-pair'),summary=panel.locator(':scope > summary');await summary.click();
  const note=panel.locator('#feedback-pair-note'),check=panel.locator('#feedback-pair-check');await expect(check).toBeDisabled();
  const d=mode=>panel.locator(`[data-feedback-detail=${mode}]`),n=mode=>panel.locator(`[data-feedback-next=${mode}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  const initial=await page.locator('#clock').textContent();
  if(testInfo.project.use.hasTouch)await n('general').tap();else await n('general').press('Enter');
  await expect(check).toBeDisabled();await d('general').click();await check.click();
  await expect(note).toContainText('יכול לעודד');await expect(note).toContainText('שינוי אחד שאפשר לבדוק');
  await d('specific').click();await expect(note).toBeEmpty();await check.click();
  await expect(note).not.toContainText('יכול לעודד');await expect(note).toContainText('שינוי אחד שאפשר לבדוק');
  await n('specific').click();await expect(n('general')).toHaveAttribute('aria-pressed','false');await check.click();
  await expect(note).toContainText('בלי סימון לסדר');await expect(note).toContainText('נוסיף מספר');
  await expect(page.locator('#start')).toBeEnabled();await expect(page.locator('#clock')).toHaveText(initial.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#feedback-pair').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round41.png')});
  await summary.click();await summary.click();await expect(check).toBeDisabled();await expect(note).toBeEmpty();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await d('specific').click();await n('specific').click();await check.click();await expect(note).toContainText('נוסיף מספר');
});

test('optional handoff restores quantity and order before the next group starts',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#handoff-check'),summary=panel.locator(':scope > summary');await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),choose=value=>panel.locator(`[data-handoff-answer=${value}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage)),clock=await page.locator('#clock').textContent();
  if(testInfo.project.use.hasTouch)await choose('approve').tap();else await choose('approve').press('Enter');
  await expect(note).toContainText('הכמות וסדר הפעולות');
  await choose('count').click();await expect(note).toContainText('עוד לא אמרנו מתי');
  await expect(choose('approve')).toHaveAttribute('aria-pressed','false');
  await choose('both').click();await expect(note).toContainText('שניים כחולים למעטפה אחרי');
  await expect(page.locator('#start')).toBeEnabled();await expect(page.locator('#clock')).toHaveText(clock.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#handoff-check').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round42.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(choose('both')).toHaveAttribute('aria-pressed','false');
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await choose('both').click();await expect(note).toContainText('שני הפרטים ברורים');
});

test('optional contributions name two helpful actions without ranking teammates',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#notice-contribution'),summary=panel.locator(':scope > summary');await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),choose=value=>panel.locator(`[data-notice-action=${value}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage)),clock=await page.locator('#clock').textContent();
  await expect(note).toBeEmpty();await expect(panel.getByText('אין צורך להגיד משהו בקול.',{exact:false})).toBeVisible();
  if(testInfo.project.use.hasTouch)await choose('announce').tap();else await choose('announce').press('Enter');
  await expect(note).toContainText('כולן ידעו לאן לגשת');
  await choose('check').click();await expect(note).toContainText('כל המידע הדרוש');
  await expect(choose('announce')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#start')).toBeEnabled();await expect(page.locator('#clock')).toHaveText(clock.trim());
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#notice-contribution').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round43.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(choose('check')).toHaveAttribute('aria-pressed','false');
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await choose('check').click();await expect(note).toContainText('כשהוספת את הרמז החסר');
});

test('optional decision recap leaves an open idea unresolved without changing completion',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  const panel=page.locator('#decision-recap'),summary=panel.locator(':scope > summary');await expect(panel).toBeHidden();
  await page.locator('[data-mode="circle"]').click();await page.locator('#open-wrapup').click();await page.locator('#station-05-extras > summary').click();await summary.click();
  const check=panel.locator('#recap-check'),note=panel.getByRole('status');
  const choose=(item,kind)=>panel.locator(`[data-recap-card=${item}][data-recap-kind=${kind}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(check).toBeDisabled();
  if(testInfo.project.use.hasTouch)await choose('one','open').tap();else await choose('one','open').press('Enter');
  await expect(check).toBeDisabled();await choose('two','decided').click();await check.click();
  await expect(note).toContainText('על מה הצוות אמר שכבר הסכים');await expect(note).toContainText('עוד לא החליט להוסיף');
  await choose('two','open').click();await expect(note).toBeEmpty();await check.click();
  await expect(note).not.toContainText('עוד לא החליט להוסיף');
  await choose('one','decided').click();await expect(choose('one','open')).toHaveAttribute('aria-pressed','false');await check.click();
  await expect(note).toContainText('את רעיון המדבקות נוכל לבדוק בפעם הבאה');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#decision-recap').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round44.png')});
  await summary.click();await summary.click();await expect(check).toBeDisabled();await expect(note).toBeEmpty();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await expect(page.locator('#station-splash')).toBeHidden();
  if(!await page.locator('#station-05-extras > summary').isVisible())await page.locator('#open-wrapup').click();
  await page.locator('#station-05-extras > summary').click();await summary.click();await choose('one','decided').click();await choose('two','open').click();await check.click();await expect(note).toContainText('חידת קלפים');
});

test('optional shared goal separates two proposals from their purpose',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#shared-goal'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const choose=key=>panel.locator(`[data-shared-goal=${key}]`),note=panel.getByRole('status'),example=panel.locator('#shared-goal-example');
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(example).toBeHidden();
  if(testInfo.project.use.hasTouch)await choose('drawing').tap();else await choose('drawing').press('Enter');
  await expect(note).toContainText('הדרך של ליה');await expect(example).toBeHidden();
  await choose('lines').click();await expect(note).toContainText('הדרך של מאיה');await expect(choose('drawing')).toHaveAttribute('aria-pressed','false');
  await choose('start').click();await expect(note).toContainText('המטרה של שתיהן');await expect(example).toContainText('הפכו קלף אחד');
  await expect(choose('lines')).toHaveAttribute('aria-pressed','false');await expect(choose('start')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#shared-goal').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round45.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(example).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await choose('start').click();await expect(example).toBeVisible();
});

test('optional decision method contrasts a tie-break with a practical check',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#decision-method'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const options=panel.locator('#method-options'),note=panel.locator('#method-note'),info=panel.locator('#method-scene');
  const scene=key=>panel.locator(`[data-method-scene=${key}]`),answer=key=>panel.locator(`[data-method-answer=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(options).toBeHidden();
  if(testInfo.project.use.hasTouch)await scene('border').tap();else await scene('border').press('Enter');
  await expect(info).toContainText('באותה מידה');await answer('try').click();await expect(note).toContainText('אין כאן תנאי נוסף לבדוק');
  await answer('draw').click();await expect(note).toContainText('אם הצוות מסכים');
  await scene('clue').click();await expect(info).toContainText('עוד לא בדקו');await expect(note).toBeEmpty();
  await expect(answer('draw')).toHaveAttribute('aria-pressed','false');await answer('draw').click();await expect(note).toContainText('לא מגלה אם אפשר לקרוא');
  await answer('try').click();await expect(note).toContainText('מאותו מרחק');await expect(note).toContainText('ובדקו שוב');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#decision-method').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round46.png')});
  await summary.click();await summary.click();await expect(options).toBeHidden();await expect(note).toBeEmpty();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await scene('clue').click();await answer('try').click();await expect(note).toContainText('מאותו מרחק');
});

test('optional clear request lets a teammate respond and offers two alternatives',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#clear-request'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const reply=panel.locator('#request-reply'),follow=panel.locator('#request-continue'),result=panel.locator('#request-result');
  const start=key=>panel.locator(`[data-request-start=${key}]`),next=key=>panel.locator(`[data-request-next=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(follow).toBeHidden();
  if(testInfo.project.use.hasTouch)await start('vague').tap();else await start('vague').press('Enter');
  await expect(reply).toContainText('מה צריך להזיז');await expect(follow).toBeHidden();
  await start('clear').click();await expect(reply).toContainText('עוד משתמשת');
  await expect(follow).toBeVisible();await expect(start('vague')).toHaveAttribute('aria-pressed','false');
  await next('near').click();await expect(result).toContainText('מספיק מקום לגיליון');
  await next('later').click();await expect(result).toContainText('יכולה לחכות');
  await expect(next('near')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#clear-request').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round47.png')});
  await start('vague').click();await expect(follow).toBeHidden();await expect(result).toBeEmpty();
  await summary.click();await summary.click();await expect(reply).toBeEmpty();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await start('clear').click();await next('near').click();await expect(result).toContainText('מספיק מקום לגיליון');
});

test('optional role limit accepts no without a reason or another task',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#role-limit'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const why=panel.locator('#limit-why'),follow=panel.locator('#limit-follow'),note=panel.locator('#limit-note');
  const answer=key=>panel.locator(`[data-limit-answer=${key}]`),response=key=>panel.locator(`[data-limit-follow=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(follow).toBeHidden();
  if(testInfo.project.use.hasTouch)await answer('no').tap();else await answer('no').press('Enter');
  await expect(why).toContainText('לא צריכה להסביר');await expect(follow).toBeVisible();
  await response('pressure').click();await expect(note).toContainText('גם בלי לשאול למה');
  await response('accept').click();await expect(note).toContainText('בלי לשבץ את נועה');
  await answer('offer').click();await expect(note).toBeEmpty();await expect(why).toContainText('הצעה, לא תנאי');
  await expect(response('accept')).toHaveAttribute('aria-pressed','false');
  await response('accept').click();await expect(note).toContainText('אם ההצעה עדיין מתאימה לה');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#role-limit').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round48.png')});
  await summary.click();await summary.click();await expect(why).toBeEmpty();await expect(follow).toBeHidden();await expect(note).toBeEmpty();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await answer('no').click();await response('accept').click();await expect(note).toContainText('בלי לשבץ את נועה');
});

test('optional short round applies two meanings to the same examples',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#short-round'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),a=panel.locator('#short-round-a'),b=panel.locator('#short-round-b');
  const rule=key=>panel.locator(`[data-short-rule=${key}]`),cards=panel.locator('dt');
  const data=await page.evaluate(()=>JSON.stringify(localStorage)),before=await cards.allTextContents();
  await expect(cards).toHaveCount(2);await expect(a).toBeHidden();await expect(b).toBeHidden();
  if(testInfo.project.use.hasTouch)await rule('time').tap();else await rule('time').press('Enter');
  await expect(a).toContainText('לא מתאים');await expect(b).toContainText('מתאים: דקה אחת');await expect(note).toContainText('רק סבב ב׳');
  await rule('turn').click();await expect(a).toContainText('מתאים: לכל משתתפת');await expect(b).toContainText('לא מתאים');
  await expect(note).toContainText('רק סבב א׳');await expect(note).toContainText('ואפשר גם לעבור');
  await expect(rule('time')).toHaveAttribute('aria-pressed','false');expect(await cards.allTextContents()).toEqual(before);
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#short-round').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round49.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(a).toBeHidden();await expect(b).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await rule('time').click();await expect(note).toContainText('רק סבב ב׳');
});

test('optional say-back reply checks the plan before work starts',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#say-back'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),plan=panel.locator('#say-plan');
  const reply=key=>panel.locator(`[data-say-reply=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));await expect(plan).toBeHidden();
  if(testInfo.project.use.hasTouch)await reply('echo').tap();else await reply('echo').press('Enter');
  await expect(note).toContainText('התכוונה לערימה הכחולה הקטנה');await expect(plan).toBeVisible();
  await expect(reply('echo')).toHaveAttribute('aria-pressed','true');
  await reply('ok').click();await expect(note).toContainText('סידר את הקלפים פעמיים');
  await expect(reply('echo')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#say-back').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round50.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(plan).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await reply('echo').click();await expect(note).toContainText('בלי עבודה כפולה');
});

test('optional clarifying question checks what keeps the talk going',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#clarify-ask'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),predict=panel.locator('#clarify-predict'),track=panel.locator('#clarify-track'),go=panel.locator('#clarify-go');
  const reply=key=>panel.locator(`[data-clarify-reply=${key}]`),guess=key=>panel.locator(`[data-clarify-guess=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(predict).toBeHidden();await expect(track).toBeHidden();
  if(testInfo.project.use.hasTouch)await reply('ask').tap();else await reply('ask').press('Enter');
  await expect(predict).toBeVisible();await expect(go).toBeDisabled();
  if(testInfo.project.use.hasTouch)await guess('more').tap();else await guess('more').press('Enter');
  await go.click();
  await expect(track.locator('li')).toHaveCount(2);
  await expect(track.locator('li').first()).toContainText('שאלת הבהרה');
  await expect(track.locator('li').nth(1)).toContainText('עצה מיידית');
  await expect(track.locator('li').first()).toHaveAttribute('data-chosen','true');
  await expect(note).toContainText('נכון');
  await reply('advice').click();await expect(track).toBeHidden();await expect(go).toBeDisabled();
  await guess('more').click();await go.click();await expect(note).toContainText('לא בדיוק');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#clarify-ask').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round51.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(track).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await reply('ask').click();await guess('more').click();await go.click();await expect(note).toContainText('נכון');
});

test('optional follow-up asks for an example after the paraphrase',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#example-ask'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),predict=panel.locator('#example-predict'),track=panel.locator('#example-track'),go=panel.locator('#example-go');
  const reply=key=>panel.locator(`[data-example-reply=${key}]`),guess=key=>panel.locator(`[data-example-guess=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(predict).toBeHidden();await expect(track).toBeHidden();
  if(testInfo.project.use.hasTouch)await reply('example').tap();else await reply('example').press('Enter');
  await expect(predict).toBeVisible();await expect(go).toBeDisabled();
  if(testInfo.project.use.hasTouch)await guess('story').tap();else await guess('story').press('Enter');
  await go.click();
  await expect(track.locator('li')).toHaveCount(2);
  await expect(track.locator('li').nth(1)).toContainText('בקשה לדוגמה');
  await expect(track.locator('li').nth(1)).toHaveAttribute('data-chosen','true');
  await expect(note).toContainText('נכון');
  await reply('why').click();await expect(track).toBeHidden();await expect(go).toBeDisabled();
  await guess('story').click();await go.click();await expect(note).toContainText('לא בדיוק');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#example-ask').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round52.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(track).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await reply('example').click();await guess('story').click();await go.click();await expect(note).toContainText('נכון');
});

test('optional reason question asks about the part, not the person',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#reason-ask'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),predict=panel.locator('#reason-predict'),track=panel.locator('#reason-track'),go=panel.locator('#reason-go');
  const reply=key=>panel.locator(`[data-reason-reply=${key}]`),guess=key=>panel.locator(`[data-reason-guess=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(predict).toBeHidden();await expect(track).toBeHidden();
  if(testInfo.project.use.hasTouch)await reply('part').tap();else await reply('part').press('Enter');
  await expect(predict).toBeVisible();await expect(go).toBeDisabled();
  if(testInfo.project.use.hasTouch)await guess('specific').tap();else await guess('specific').press('Enter');
  await go.click();
  await expect(track.locator('li')).toHaveCount(2);
  await expect(track.locator('li').nth(0)).toContainText('החלק שהרגיש כבד');
  await expect(track.locator('li').nth(0)).toHaveAttribute('data-chosen','true');
  await expect(note).toContainText('נכון');
  await reply('blame').click();await expect(track).toBeHidden();await expect(go).toBeDisabled();
  await guess('specific').click();await go.click();await expect(note).toContainText('לא בדיוק');
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#reason-ask').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round53.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(track).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await reply('part').click();await guess('specific').click();await go.click();await expect(note).toContainText('נכון');
});

test('optional chain puts the three follow-ups in order',async({page,context},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await open(page);
  await exposeOptionalShelf(page);
  const panel=page.locator('#chain-order'),summary=panel.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();await summary.click();
  const note=panel.getByRole('status'),next=panel.locator('#chain-next'),track=panel.locator('#chain-track'),go=panel.locator('#chain-go');
  const one=key=>panel.locator(`[data-chain-first=${key}]`),two=key=>panel.locator(`[data-chain-second=${key}]`);
  const data=await page.evaluate(()=>JSON.stringify(localStorage));
  await expect(next).toBeHidden();await expect(track).toBeHidden();
  if(testInfo.project.use.hasTouch)await one('back').tap();else await one('back').press('Enter');
  await expect(next).toBeVisible();await expect(go).toBeDisabled();
  await two('back').click();await expect(note).toContainText('כל צעד פעם אחת');await expect(go).toBeDisabled();
  await two('example').click();await go.click();
  await expect(track.locator('li')).toHaveCount(3);
  expect(await track.locator('li').allTextContents()).toEqual(expect.not.arrayContaining([expect.stringMatching(/^\d+\./)]));
  await expect(track.locator('li').nth(0)).toHaveAttribute('data-chosen','true');
  await expect(track.locator('li').nth(1)).toHaveAttribute('data-chosen','true');
  await expect(track.locator('li').nth(2)).not.toHaveAttribute('data-chosen','true');
  await expect(note).toContainText('נכון');
  await one('reason').click();await expect(track).toBeHidden();await expect(go).toBeDisabled();
  await two('example').click();await go.click();await expect(note).toContainText('בחרתם ״לשאול על הסיבה״ בהתחלה');
  await expect(note).not.toContainText('בשלב השני');
  await two('back').click();await expect(track).toBeHidden();await go.click();
  await expect(note).toContainText('בחרתם ״לחזור על מה שהבנתם״ בשלב השני');
  await expect(note).toContainText('בחרתם ״לשאול על הסיבה״ בהתחלה');
  await one('back').click();await two('reason').click();await go.click();
  await expect(note).toContainText('בחרתם ״לשאול על הסיבה״ בשלב השני');await expect(note).not.toContainText('בהתחלה');
  await two('back').click();await expect(track).toBeHidden();await expect(go).toBeDisabled();
  await two('reason').click();await go.click();
  await expect(page.locator('#unlock')).toBeDisabled();await expect(page.locator('#checklist input:checked')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(data);expect(posts).toEqual([]);
  const audit=await new AxeBuilder({page}).include('#chain-order').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(audit.violations.map(({id})=>id)).toEqual([]);
  await panel.screenshot({path:testInfo.outputPath('station-05-round54.png')});
  await summary.click();await summary.click();await expect(note).toBeEmpty();await expect(track).toBeHidden();
  await page.waitForFunction(async()=>Boolean(navigator.serviceWorker.controller&&await caches.match('./js/race-practice.js')));
  await context.setOffline(true);await page.reload();await exposeOptionalShelf(page);await expect(page.locator('#station-splash')).toBeHidden();
  if(!await summary.isVisible())await page.locator('[data-mode="circle"]').click();
  await summary.click();await one('back').click();await two('example').click();await go.click();await expect(note).toContainText('נכון');
});


test('short race route finishes after one takeaway without opening any extras', async ({page},testInfo) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install(); await open(page);
  await expect(page.locator('#choice')).toContainText('עד 10 דקות');
  await page.locator('[data-mode="architect"]').click();
  await page.locator('#start').click();
  await page.clock.fastForward(120_000);
  await page.locator('#rotate-roles').click();
  await page.clock.fastForward(120_000);
  await page.locator('#open-wrapup').click();
  await expect(page.locator('#peer-heading')).toBeFocused();
  await expect(page.locator('#peer-draw')).toBeHidden();
  await expect(page.locator('#station-05-extras')).not.toHaveAttribute('open','');
  await expect(page.locator('#insight-1')).toBeVisible();
  await page.locator('#insight-1').fill('חזרנו במילים שלנו לפני שציירנו');
  for (const box of await page.locator('[data-check]').all()) await box.check();
  await expect(page.locator('#unlock')).toBeEnabled();
  await page.locator('#peer-discovery').scrollIntoViewIfNeeded();
  await page.evaluate(()=>document.querySelector('#peer-discovery').scrollIntoView({block:'start'}));
  await page.screenshot({path:testInfo.outputPath('station-05-r56.png')});
  await page.locator('#unlock').click();
  await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
  await expect(page.locator('#next')).toHaveAttribute('href',next);
  if (await page.locator('#global-count').count()) await expect.poll(() => posts).toEqual([{team_name:'קבוצה',station:5}]);
  await page.route(hub,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><h1>Race home</h1><div style="height:1400px"></div><h2 id="stations-heading">Direct map destination</h2><div style="height:1000px"></div>'}));
  await page.getByRole('link',{name:'חזרה מיד למפת המרוץ'}).click();
  await expect(page).toHaveURL(next);
  await expect(page.getByRole('heading',{name:'Direct map destination'})).toBeInViewport();
});

test('required clock and finish stay above the one optional shelf on both routes', async ({page},testInfo) => {
  test.setTimeout(65_000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const shelf=page.locator('#activity-extras'), summary=shelf.locator(':scope > summary');
  await page.locator('[data-mode="circle"]').click();
  await page.locator('#draw').click();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#rotate-roles')).toBeVisible();
  await expect(shelf).not.toHaveAttribute('open','');
  await expect(page.locator('#chain-order')).toBeHidden();
  const order=await page.evaluate(()=>['dilemma','start','rotate-roles','open-wrapup','activity-extras'].every((id,i,ids)=>i===0||Boolean(document.getElementById(ids[i-1]).compareDocumentPosition(document.getElementById(id))&Node.DOCUMENT_POSITION_FOLLOWING)));
  expect(order).toBe(true);
  await page.locator('#dilemma').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.screenshot({path:testInfo.outputPath('station-05-r57-circle.png')});
  await summary.focus();await summary.press('Enter');
  await expect(page.locator('#chain-order')).toBeVisible();
  await expect(page.locator('#perspective-practice')).toBeHidden();
  await summary.press('Enter');
  await page.locator('#switch-activity').click();
  const drawing=page.locator('[data-mode="architect"]');
  if(testInfo.project.use.hasTouch) await drawing.tap(); else await drawing.press('Enter');
  await expect(page.locator('#diagram-toggle')).toBeVisible();
  await page.locator('#diagram-toggle').click();
  await expect(page.locator('#diagram-text > summary')).toBeVisible();
  await expect(page.locator('#builder-board > summary')).toBeVisible();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#perspective-practice')).toBeHidden();
  await page.locator('#start').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:testInfo.outputPath('station-05-r57-architect.png')});
  await summary.click();await expect(page.locator('#perspective-practice')).toBeVisible();
  await expect(page.locator('#chain-order')).toBeHidden();
  await scan(page);
});

test('one participant can finish either solo route without changing a saved group or reporting progress', async ({page,context},testInfo) => {
  test.setTimeout(75000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install();
  const prior = {'nitzanim_v1_active_team':'SOLOGROUP','nitzanim_v1_team_name':'צוות שמור','nitzanim_v1_hub_registered_team':'צוות שמור','nitzanim_v1_start_time':'1700000000000','nitzanim_v1_station03_complete':'true'};
  await page.addInitScript(prior => { if (!localStorage.getItem('nitzanim_v1_team_name')) for (const [k,v] of Object.entries(prior)) localStorage.setItem(k,v); }, prior);
  const requests=[];
  await context.route('**/*supabase.co/**', r => { requests.push(r.request().method());return r.fulfill({json:[],headers:{'Access-Control-Allow-Origin':'*'}}); });
  for (const mode of ['architect','circle']) {
    await page.goto('?solo=1');
    await expect(page.locator('#solo-banner')).toBeVisible();
    await expect(page.locator('#race-clock,#demo-banner,[data-race-entry]')).toHaveCount(3);
    for(const id of ['#race-clock','#demo-banner','[data-race-entry]','#result']) await expect(page.locator(id)).toBeHidden();
    await expect(page.locator('#staff-logo')).toBeDisabled();
    if (mode==='architect') await page.locator('#solo-banner').screenshot({path:testInfo.outputPath('station05-solo-entry.png')});
    await page.locator(`[data-mode=${mode}]`).click();
    await expect(page.locator('#solo-roles')).toBeVisible();
    await expect(page.locator(`#solo-${mode}`)).toBeVisible();
    await page.locator(`#solo-${mode}`).screenshot({path:testInfo.outputPath(`station05-solo-${mode}.png`)});
    if (mode==='architect') {
      await page.locator('#diagram-toggle').click(); await expect(page.locator('#diagram')).toBeVisible();
      await page.locator('#diagram-toggle').click(); await expect(page.locator('#diagram')).toBeHidden();
    } else await page.locator('#draw').click();
    await page.locator('#start').click();
    await expect(page.locator('#rotate-roles')).toBeDisabled();
    await page.clock.fastForward(mode==='architect' ? 120000 : 90000);
    await page.locator('#rotate-roles').click();
    await expect(page.locator('#round-label')).toContainText('סבב שני');
    if(mode==='architect') { await page.locator('#diagram-toggle').click(); await expect(page.locator('#diagram')).toBeVisible(); }
    else await expect(page.locator('#twist-text')).not.toBeEmpty();
    await page.clock.fastForward(mode==='architect' ? 120000 : 90000);
    await page.locator('#open-wrapup').click();
    await expect(page.locator('#solo-wrapup')).toBeVisible();
    await expect(page.getByLabel('כתבו משפט אחד: מה עזר לכן לעבוד יחד?')).toBeVisible();
    await expect(page.locator('#synergy-help')).toContainText('חזרנו על ההוראה לפני שציירנו');
    await expect(page.locator('#wrapup .next-action')).toHaveText('ענו על שאלת הסיום בלי לכתוב תשובה נוספת.');
    await page.locator('#peer-discovery').screenshot({path:testInfo.outputPath(`station05-r60-recap-${mode}.png`)});
    await expect(page.locator('#unlock')).toBeDisabled();
    await page.locator('#insight-1').fill('השוויתי רעיונות לפני הבחירה');
    for(const check of await page.locator('[data-check]').all()) await check.check();
    await page.locator('#unlock').click();
    await expect(page.locator('#pass-code')).toHaveText('NIZ-5S2');
    const direct=page.getByRole('link',{name:'חזרה מיד למפת המרוץ'}), optional=page.locator('#next');
    await expect(direct).toBeVisible();
    await expect(optional).toHaveAccessibleName('טריוויה קצרה ואז למפה (רשות)');
    expect(await direct.evaluate((link, id) => Boolean(link.compareDocumentPosition(document.getElementById(id)) & Node.DOCUMENT_POSITION_FOLLOWING), 'next')).toBe(true);
    await page.clock.fastForward(3200);
    await expect(page.locator('#station-toast')).toBeEmpty();
    await direct.locator('..').evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    await direct.locator('..').screenshot({path:testInfo.outputPath(`r62-${mode}-exit.png`)});
    await expect(page.locator('#practice-05')).toBeVisible();
    if(mode==='circle') {
      const practice=page.locator('#practice-05'), repeat=practice.locator('#practice-revoice');
      await practice.locator(':scope > summary').click();
      await repeat.locator(':scope > summary').click();
      await repeat.locator('[data-revoice=faithful]').click();
      await expect(repeat.locator('#revoice-check')).toBeVisible();
    }
    await expect(page.locator('#progress-note')).toBeHidden();
    await page.locator('#next').click();
    await expect(page.locator('#trivia-dialog')).toBeVisible();
    await page.locator('#trivia-options button').first().click();
    await page.locator('#trivia-skip').click();
    await expect(page.locator('#trivia-dialog')).toBeHidden();
    expect(await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)))).toEqual(prior);
  }
  expect(requests).toEqual([]);
  await page.locator('#solo-banner a').click();
  await expect(page.locator('#solo-banner')).toBeHidden();
  await expect(page.locator('[data-race-entry]')).toBeVisible();
  await expect(page.locator('#race-clock')).toBeVisible();
  expect(new URL(page.url()).searchParams.has('solo')).toBe(false);
});


test('role switch distinguishes first availability from the suggested halfway time', async ({page},testInfo) => {
  await page.clock.install();
  for (const [route,solo,half,ms] of [['architect',true,'02:00',120000], ['circle',false,'01:30',90000]]) {
    await page.goto(solo ? '?solo=1' : path);
    await expect(page.locator('#race-loading')).toBeHidden();
    await page.locator(`[data-mode=${route}]`).click();
    if (route==='circle') await page.locator('#draw').click();
    const rotate=page.locator('#rotate-roles'), hint=page.locator('#rotate-note');
    await expect(rotate).toBeDisabled();
    if (solo) await expect(rotate).toHaveText('עברו לתפקיד השני והתחילו סבב שני');
    await page.locator('#start').click();
    await page.clock.fastForward(30000);
    await expect(rotate).toBeEnabled();
    await expect(hint).toHaveText(`אפשר להחליף כבר עכשיו. מומלץ להחליף כשהשעון מראה ${half}.`);
    await hint.screenshot({path:testInfo.outputPath(`r61-${route}-handoff.png`)});
    await page.clock.fastForward(ms-30000);
    await expect(hint).toContainText(solo ? 'עברו לתפקיד השני.' : 'העבירו כל תפקיד לחברה הבאה');
    await rotate.click();
    await expect(rotate).toBeHidden();
    await expect(hint).toBeHidden();
    await expect(page.locator('#round-label')).toContainText('סבב שני');
  }
});
