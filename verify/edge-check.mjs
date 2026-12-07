import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));

// 1) Nested lists: keyboard move inside .n2 must not disturb outer order.
await page.goto('http://127.0.0.1:8765/tests/nested.html');
await page.waitForFunction(() => window.Sortable);
const nested = await page.evaluate(() => {
  const n2 = document.querySelector('.n2');
  const first = n2.children[0]; // Item 3.1
  first.focus();
  const before = Array.from(n2.children).map(c => c.textContent.trim());
  // drive via trusted-ish dispatched events through the page's own handler
  first.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  for (let i = 0; i < 2; i++) first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  first.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  const after = Array.from(n2.children).map(c => c.textContent.trim());
  const outer = Array.from(document.getElementById('list1').children).map(c => c.firstChild.textContent.trim().slice(0, 8));
  return { before, after, outer, active: document.activeElement === first };
});
console.log('nested', JSON.stringify(nested));
assert.deepEqual(nested.after, ['Item 3.2', 'Item 3.3', 'Item 3.1', 'Item 3.4']);
assert.ok(nested.active, 'focus retained in nested item');

// 2) keyboard:false -> no tabindex added and no key handling.
await page.goto('http://127.0.0.1:8765/verify/pages/min.html');
const optOut = await page.evaluate(() => {
  const wrap = document.createElement('div');
  wrap.id = 'optout-list';
  wrap.innerHTML = '<div data-id="p1">P1</div><div data-id="p2">P2</div>';
  document.body.appendChild(wrap);
  window.__optout = new Sortable(wrap, { keyboard: false, animation: 0 });
  const item = wrap.children[0];
  item.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  return {
    tabindex: Array.from(wrap.children).map(c => c.getAttribute('tabindex')),
    chosen: item.classList.contains('sortable-chosen')
  };
});
console.log('keyboard:false', JSON.stringify(optOut));
assert.deepEqual(optOut.tabindex, [null, null]);
assert.equal(optOut.chosen, false);

// 3) PluginManager hardening: pluginEvent with no payload must not throw.
const hard = await page.evaluate(() => {
  try {
    // Reach the module manager through a mounted plugin event path is not exposed;
    // instead mount a custom plugin whose hook receives events and call Sortable lifecycle.
    let hookPayloads = [];
    function CustomPlugin() {}
    CustomPlugin.prototype = {
      dragStarted(payload) { hookPayloads.push(Object.keys(payload)); },
      drop(payload) { hookPayloads.push(['drop', typeof payload.cancel]); }
    };
    Object.assign(CustomPlugin, { pluginName: 'customProbe', initializeByDefault: true });
    Sortable.mount(CustomPlugin);
    const el = document.createElement('div');
    el.id = 'custom-list';
    el.innerHTML = '<div data-id="x">X</div><div data-id="y">Y</div>';
    document.body.appendChild(el);
    const s = new Sortable(el, { customProbe: true, animation: 0 });
    const item = el.children[0];
    item.focus();
    item.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    item.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    return { hookPayloads, order: Array.from(el.children).map(c => c.dataset.id), errors: window.__errors || [] };
  } catch (e) { return { threw: e.message, stack: e.stack }; }
});
console.log('custom plugin', JSON.stringify(hard));
assert.ok(!hard.threw, 'custom plugin flow did not throw: ' + hard.threw);
assert.deepEqual(hard.order, ['y', 'x']);
assert.ok(hard.hookPayloads.some(p => Array.isArray(p) && p.includes('cancel')), 'plugin payload had cancel attached');

console.log('pageerrors', errs);
assert.deepEqual(errs, []);
await browser.close();
console.log('EDGE CHECKS OK');
