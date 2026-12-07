import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:8765/verify/pages/kb.html?scenario=spill&count=8', { waitUntil: 'load' });
await page.waitForFunction(() => window.__sortable);
const geo = await page.evaluate(() => {
  const box = document.getElementById('scrollbox');
  const el = document.querySelector('[data-id="id-2"]');
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { boxClientH: box.clientHeight, scrollH: box.scrollHeight, boxTop: b.top, itemTop: r.top, itemBottom: r.bottom, viewH: innerHeight };
});
console.log('geo', geo);
await page.locator('[data-id="id-2"]').focus();
await page.keyboard.press('Space');
for (let i=1;i<=4;i++){ await page.keyboard.press('ArrowDown'); await page.waitForTimeout(30); }
const after = await page.evaluate(() => {
  const box = document.getElementById('scrollbox');
  const el = document.querySelector('[data-id="id-2"]');
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { order: window.__order(), scrollTop: box.scrollTop, itemTop: Math.round(r.top), itemBottom: Math.round(r.bottom), boxTop: Math.round(b.top), boxBottom: Math.round(b.bottom), active: document.activeElement.getAttribute('data-id'), errors: window.__errors };
});
console.log('after', after);
await browser.close();
