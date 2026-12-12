'use strict';
// UI flow tests (real browser). Requires Playwright (`npm i -D playwright` + a browser) and a built ucode.html (repo root).
// Run with: node --test src/test/ui.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* skipped below */ }
const APP = path.resolve(__dirname, '../../ucode.html');
const skip = !chromium ? 'playwright not installed' : !fs.existsSync(APP) ? 'ucode.html not built (node src/build.js)' : false;
const URL_ = pathToFileURL(APP).href;

let browser, page, errors;
test.before(async () => { if (!skip) browser = await chromium.launch(); });
test.after(async () => { if (browser) await browser.close(); });
test.beforeEach(async () => {
  if (skip) return;
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_);
});
test.afterEach(async () => {
  if (skip) return;
  await page.close();
  assert.deepEqual(errors, [], 'no JS errors');
});

// Navigation runs through the async `hashchange` event, so assertions poll until the UI settles.
async function settle(read, expected, what) {
  let last;
  for (let i = 0; i < 60; i++) {
    try { last = await read(); } catch (e) { last = undefined; }
    if (last === expected) return;
    await page.waitForTimeout(50);
  }
  assert.equal(last, expected, what);
}
const readTitle = () => page.textContent('#btitle');
const readSel = () => page.getAttribute('td.sel', 'data-cp', { timeout: 100 });
const title = () => readTitle();
const selCp = () => readSel();
const expectTitle = (t) => settle(readTitle, t, 'block title');
const expectSel = (cp) => settle(readSel, String(cp), 'selected cp');
const cellCount = () => page.locator('td.c[data-cp]').count();

test('loads at Basic Latin with every block listed', { skip }, async () => {
  assert.equal(await title(), 'Basic Latin');
  assert.equal(await page.locator('.blk').count(), 327);
  assert.equal(await cellCount(), 128);
  assert.match(await page.textContent('#ver'), /15\.0\.0/);
  assert.equal(await page.locator('td.sel').count(), 0);
});

test('top bar shows the version from version.txt', { skip }, async () => {
  const vf = path.resolve(__dirname, '../../version.txt');
  if (!fs.existsSync(vf)) return;
  const v = fs.readFileSync(vf, 'utf8').split(/\r?\n/)[0].trim();
  assert.equal((await page.textContent('#appver')).replace(/^v/, ''), v);
});

test('footer carries the Unicode copyright notice and terms link', { skip }, async () => {
  const t = await page.textContent('#legal');
  assert.match(t, /© 2022 Unicode®, Inc\./);
  assert.match(t, /Version 15\.0\.0/);
  assert.equal(await page.getAttribute('#legal a >> nth=0', 'href'), 'https://www.unicode.org/terms_of_use.html');
});

test('app icon is embedded (favicon + touch icon) and decodes as an image', { skip }, async () => {
  const href = await page.getAttribute('link[rel="icon"]', 'href');
  assert.match(href, /^data:image\/png;base64,/);
  assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /^data:image\/png;base64,/);
  const dims = await page.evaluate((h) => new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = rej; i.src = h;
  }), href);
  assert.deepEqual(dims, [32, 32]);
  assert.equal(await page.locator('[href="__ICON32__"], [href="__ICON180__"], [src="__ICON180__"]').count(), 0, 'no unreplaced placeholders');
});

test('header shows the icon just left of the "ucode" title', { skip }, async () => {
  const logo = page.locator('header.top h1 img.logo');
  assert.equal(await logo.count(), 1);
  assert.match(await logo.getAttribute('src'), /^data:image\/png;base64,/);
  assert.ok(await logo.evaluate((i) => i.complete && i.naturalWidth > 0), 'image decodes');
  const lb = await logo.boundingBox();
  const tb = await page.locator('header.top h1').evaluate((h) => {
    const r = document.createRange(); r.setStart(h.childNodes[1], 0); r.setEnd(h.childNodes[1], 5); // the text "ucode"
    const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, h: b.height, text: r.toString() };
  });
  assert.equal(tb.text, 'ucode');
  assert.ok(lb.x + lb.width <= tb.x + 1, 'icon is left of the title text');
  assert.ok(Math.abs((lb.y + lb.height / 2) - (tb.y + tb.h / 2)) < 6, 'vertically centred with the title');
});

test('Next / Prev page through blocks', { skip }, async () => {
  await page.click('#next');
  await expectTitle('Latin-1 Supplement');
  await page.click('#next');
  await expectTitle('Latin Extended-A');
  await page.click('#prev');
  await expectTitle('Latin-1 Supplement');
  await page.click('#prev');
  await expectTitle('Basic Latin');
  assert.equal(await page.isDisabled('#prev'), true, 'cannot go before the first block');
});

test('choosing a block from the sidebar; filter box narrows the list', { skip }, async () => {
  await page.fill('#bf', 'greek');
  const n = await page.locator('.blk').count();
  assert.ok(n >= 2 && n < 10, 'filtered, got ' + n);
  await page.click('.blk:has-text("Greek and Coptic")');
  await expectTitle('Greek and Coptic');
  assert.match(await page.textContent('#brange'), /U\+0370–U\+03FF/);
  assert.equal(await page.locator('td.un').count() > 0, true, 'reserved cells are hatched');
});

test('huge blocks are split into pages of 256 code points', { skip }, async () => {
  await page.fill('#bf', 'CJK Unified Ideographs');
  await page.click('.blk:has(span:text-is("CJK Unified Ideographs"))');
  await expectTitle('CJK Unified Ideographs');
  assert.equal(await cellCount(), 256);
  assert.equal(await page.inputValue('#pgin'), '1');
  await page.click('#next');
  await settle(() => page.inputValue('#pgin'), '2', 'page 2');
  assert.equal(await page.getAttribute('td.c[data-cp] >> nth=0', 'data-cp'), String(0x4e00 + 256));
  await page.fill('#pgin', '82');
  await page.dispatchEvent('#pgin', 'change');
  await settle(() => page.inputValue('#pgin'), '82', 'last page');
  await page.click('#next'); // crosses into the next block
  await settle(async () => (await title()) !== 'CJK Unified Ideographs', true, 'moved to next block');
});

test('search lists matching code points; selecting one shows its block with the cell highlighted', { skip }, async () => {
  await page.fill('#q', 'snowman');
  await page.waitForSelector('.res');
  const first = await page.textContent('.res >> nth=0');
  assert.match(first, /SNOWMAN/);
  assert.equal(await page.locator('#tab-results').getAttribute('aria-selected'), 'true');
  await page.click('.res:has-text("U+2603")');
  await expectTitle('Miscellaneous Symbols');
  await expectSel(0x2603);
  assert.equal(await page.locator('td.sel').count(), 1);
  assert.match(await page.textContent('#detail'), /SNOWMAN/);
  assert.match(await page.textContent('#detail'), /E2 98 83/, 'UTF-8 bytes');
  assert.match(page.url(), /cp=2603/);
  assert.match(page.url(), /q=snowman/, 'search persists while browsing');
  // the result stays highlighted in the list
  assert.equal(await page.locator('.res.cur').count(), 1);
});

test('selecting a result inside a paged block jumps to the right page', { skip }, async () => {
  await page.fill('#q', 'U+D7A3');
  await page.waitForSelector('.res');
  await page.click('.res >> nth=0');
  await expectTitle('Hangul Syllables');
  await expectSel(0xd7a3);
  assert.equal(await page.inputValue('#pgin'), '44');
  assert.match(await page.textContent('#detail'), /HANGUL SYLLABLE HIH/);
});

test('hex, literal-character and no-match searches; Enter opens the first hit', { skip }, async () => {
  await page.fill('#q', 'À');
  await page.press('#q', 'Enter');
  await expectSel(0xc0);
  await expectTitle('Latin-1 Supplement');

  await page.fill('#q', 'qqqqzzzz');
  await page.waitForSelector('.resinfo:has-text("No characters match")');

  await page.click('#clear');
  assert.equal(await page.inputValue('#q'), '');
  await settle(() => page.locator('#tab-blocks').getAttribute('aria-selected'), 'true', 'back to blocks tab');
});

test('deep links: #cp= selects the cell, shows details and combining marks on a dotted circle', { skip }, async () => {
  await page.goto(URL_ + '#cp=0300');
  assert.equal(await title(), 'Combining Diacritical Marks');
  assert.equal(await selCp(), '768');
  assert.match(await page.textContent('#detail'), /COMBINING GRAVE ACCENT/);
  assert.match(await page.textContent('#detail'), /Nonspacing Mark/);
  assert.ok((await page.textContent('td.sel .gl')).startsWith('◌'));
});

test('detail links navigate (decomposition) and Back restores the previous selection', { skip }, async () => {
  await page.goto(URL_ + '#cp=00C0');
  await page.click('#detail a.cpl-link:has-text("U+0300")');
  await expectSel(768);
  await page.goBack();
  await expectSel(192);
  await expectTitle('Latin-1 Supplement');
});

test('unassigned and control code points', { skip }, async () => {
  await page.goto(URL_ + '#cp=0378');
  assert.match(await page.textContent('#detail'), /Unassigned|Reserved/);
  await page.goto(URL_ + '#cp=0000');
  assert.match(await page.textContent('#detail'), /NULL/);
  assert.equal((await page.textContent('td.sel .gl')).trim(), 'NUL');
});

test('keyboard: arrows move the selection, PageDown goes to the next page, "/" focuses search', { skip }, async () => {
  await page.goto(URL_ + '#cp=0041');
  await page.keyboard.press('ArrowRight');
  await expectSel(66);
  await page.keyboard.press('ArrowDown');
  await expectSel(66 + 16);
  await page.keyboard.press('ArrowLeft');
  await expectSel(65 + 16);
  await page.keyboard.press('ArrowUp');
  await expectSel(65);
  await page.keyboard.press('PageDown');
  await expectTitle('Latin-1 Supplement');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'q');
});

test('supplementary-plane blocks render with wide row labels', { skip }, async () => {
  await page.goto(URL_ + '#cp=1F600');
  assert.equal(await title(), 'Emoticons');
  assert.match(await page.textContent('th.rowh >> nth=0'), /^1F6[0-9A-F]$|^1F60$/);
  assert.match(await page.textContent('#detail'), /GRINNING FACE/);
  assert.match(await page.textContent('#detail'), /F0 9F 98 80/);
});
