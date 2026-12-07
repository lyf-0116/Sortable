import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setContent('<div id="l"><div>1</div><div>2</div></div>');
console.log('chrome ok', await page.evaluate(() => navigator.userAgent));
await browser.close();
