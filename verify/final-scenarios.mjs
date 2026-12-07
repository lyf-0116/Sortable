import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));

// A) ~20 filter conditions: move the first item ten slots down via keys.
await page.goto('http://127.0.0.1:8765/verify/pages/kb.html?scenario=many');
await page.waitForFunction(() => window.__sortable);
await page.locator('#list [data-id="id-1"]').focus();
await page.keyboard.press('Space');
for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown');
const manyOrder = await page.evaluate(() => window.__order());
const manyEnd = await page.evaluate(() => window.__events.filter(e => e.name === 'end').pop());
await page.keyboard.press('Space');
const manyEndAfter = await page.evaluate(() => window.__events.filter(e => e.name === 'end').pop());
const scrollTop = await page.evaluate(() => document.getElementById('scrollbox').scrollTop);
console.log('many:', { idx: manyOrder.indexOf('id-1'), end: [manyEndAfter.oldIndex, manyEndAfter.newIndex], scrollTop, count: manyOrder.length });
assert.equal(manyOrder.indexOf('id-1'), 10);
assert.deepEqual([manyEndAfter.oldIndex, manyEndAfter.newIndex], [0, 10]);
assert.ok(scrollTop > 0, 'long column auto-scrolls to follow item');

// B) Pointer drag outside the revertOnSpill list must still spring back.
await page.goto('http://127.0.0.1:8765/verify/pages/kb.html?scenario=spill&count=8');
await page.waitForFunction(() => window.__sortable);
const before = await page.evaluate(() => window.__order());
const box = await page.locator('#list [data-id="id-1"]').boundingBox();
const startX = box.x + box.width / 2, startY = box.y + box.height / 2;
await page.mouse.move(startX, startY);
await page.mouse.down();
await page.mouse.move(startX, 760, { steps: 24 });
await page.waitForTimeout(250);
await page.mouse.up();
await page.waitForTimeout(400);
const after = await page.evaluate(() => ({ order: window.__order(), spill: window.__events.some(e => e.name === 'spill'), events: window.__events.map(e => e.name), errors: window.__errors }));
console.log('spill pointer:', JSON.stringify(after));
console.log('pageerrors:', errs);
assert.deepEqual(errs, []);
assert.deepEqual(after.errors, []);
assert.equal(after.spill, true, 'spill event fired for pointer drag outside');
assert.deepEqual(after.order, before, 'RevertOnSpill springs the item back');

await browser.close();
console.log('FINAL SCENARIOS OK');
