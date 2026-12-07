import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:8765/verify/pages/kb.html?scenario=spill', { waitUntil: 'load' });
await page.waitForFunction(() => window.__sortable);
const log = await page.evaluate(() => {
  const out = [];
  const el = document.querySelector('[data-id="id-2"]');
  el.focus();
  out.push({ step: 'focus', active: document.activeElement.getAttribute('data-id'), scrollTop: document.getElementById('scrollbox').scrollTop });
  window.__pressKey(' ', el);
  out.push({ step: 'space', chosen: el.classList.contains('sortable-chosen'), active: document.activeElement.getAttribute('data-id'), events: window.__events.map(e=>e.name) });
  for (let i = 1; i <= 4; i++) {
    window.__pressKey('ArrowDown', el);
    out.push({ step: 'down'+i, order: window.__order(), active: document.activeElement && document.activeElement.getAttribute('data-id'), changes: window.__events.filter(e=>e.name==='change').map(e=>e.newIndex), scrollTop: document.getElementById('scrollbox').scrollTop });
  }
  out.push({ errors: window.__errors });
  return out;
});
console.log(JSON.stringify(log, null, 1));
await browser.close();
