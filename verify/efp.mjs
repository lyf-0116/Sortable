import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setContent('<div id="a" style="height:200px">x</div>');
const res = await page.evaluate(() => {
  const out = {};
  for (const args of [[undefined, undefined], [NaN, NaN], [null, null], [0, 0]]) {
    try { const el = document.elementFromPoint(...args); out[JSON.stringify(args)] = el ? el.id || el.tagName : String(el); }
    catch (e) { out[JSON.stringify(args)] = 'THROW: ' + e.message; }
  }
  return out;
});
console.log(res);
await browser.close();
