import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:8765';
const CHROME = '/usr/bin/google-chrome';

const browser = await chromium.launch({
	executablePath: CHROME,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push('pageerror: ' + err.message));
page.on('console', (msg) => {
	if (msg.type() === 'error') pageErrors.push('console.error: ' + msg.text());
});

let passed = 0;
let failed = 0;
async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('PASS  ' + name);
	} catch (err) {
		failed++;
		console.error('FAIL  ' + name + '\n' + (err && err.stack ? err.stack : err));
	}
}

async function gotoPage(scenario, query = '') {
	await page.goto(`${BASE}/verify/pages/kb.html?scenario=${scenario}${query}`, { waitUntil: 'load' });
	await page.waitForFunction(() => !!(window.__sortable && window.__order));
	pageErrors.length = 0;
	await page.evaluate(() => { window.__events.length = 0; window.__errors.length = 0; });
}

const order = () => page.evaluate(() => window.__order());
const textOrder = () => page.evaluate(() => window.__textOrder());
const events = () => page.evaluate(() => window.__events.slice());
const harnessErrors = () => page.evaluate(() => window.__errors.slice());
const activeId = () => page.evaluate(() => window.__activeId());
const focusId = (id) => page.locator(`[data-id="${id}"]`).focus();
const press = (key) => page.keyboard.press(key);
const chosen = (id) => page.evaluate((did) =>
	document.querySelector(`[data-id="${did}"]`).classList.contains('sortable-chosen'), id);

function expectOrder(actual, expected, label) {
	assert.deepEqual(actual, expected, label || 'order mismatch');
}

// 1. Every draggable item is a Tab stop.
await test('Tab reaches every condition item', async () => {
	await gotoPage('basic');
	assert.deepEqual(await page.evaluate(() => window.__tabIndexes()), ['0', '0', '0', '0', '0']);
	await page.evaluate(() => document.body.focus());
	const seq = [];
	for (let i = 0; i < 5; i++) {
		await press('Tab');
		seq.push(await activeId());
	}
	assert.deepEqual(seq, ['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);
});

// 2. Space pickup, three discrete Down presses = three slots, Space drop.
await test('Space pickup + 3x Down moves 3 slots + drop indices match DOM', async () => {
	await gotoPage('basic');
	await focusId('id-1');
	await press('Space');
	assert.equal(await chosen('id-1'), true, 'chosen class after Space');
	assert.equal(await activeId(), 'id-1', 'focus on picked item');

	const expectedAfter = [
		['id-2', 'id-1', 'id-3', 'id-4', 'id-5'],
		['id-2', 'id-3', 'id-1', 'id-4', 'id-5'],
		['id-2', 'id-3', 'id-4', 'id-1', 'id-5']
	];
	for (let i = 0; i < 3; i++) {
		await press('ArrowDown');
		expectOrder(await order(), expectedAfter[i], `after Down #${i + 1}`);
		assert.equal(await activeId(), 'id-1', `focus retained after move #${i + 1}`);
	}

	let evts = await events();
	let changes = evts.filter((e) => e.name === 'change');
	assert.deepEqual(changes.map((e) => e.newIndex), [1, 2, 3], 'change indices one per press');
	assert.ok(changes.every((e) => e.item === 'Item 1'));

	await press('Space'); // confirm drop
	expectOrder(await order(), expectedAfter[2], 'order after drop');
	assert.equal(await activeId(), 'id-1', 'focus stays on dropped item');

	evts = await events();
	const choose = evts.find((e) => e.name === 'choose');
	const start = evts.find((e) => e.name === 'start');
	const update = evts.find((e) => e.name === 'update');
	const sort = evts.filter((e) => e.name === 'sort');
	const end = evts.find((e) => e.name === 'end');
	assert.ok(choose && start, 'choose+start dispatched');
	assert.ok(update, 'update dispatched on drop');
	assert.equal(sort.length, 1, 'single sort event in same list');
	assert.ok(end, 'end dispatched');
	assert.deepEqual([end.oldIndex, end.newIndex], [0, 3], 'end indices');
	assert.deepEqual([end.oldDraggableIndex, end.newDraggableIndex], [0, 3], 'draggable indices');
	assert.equal(end.item, 'Item 1');
	assert.deepEqual([update.oldIndex, update.newIndex], [0, 3], 'update indices');

	// Callback positions must agree with the real DOM order.
	const texts = await textOrder();
	assert.ok(texts[end.newIndex].includes('Item 1'), 'end.newIndex points at dragged item');
	assert.ok(texts[update.newIndex].includes('Item 1'), 'update.newIndex points at dragged item');

	assert.deepEqual(pageErrors, [], 'no page errors');
	assert.deepEqual(await harnessErrors(), [], 'no harness-reported errors');
});

// 3. Fast synchronous repeated key events each move one slot.
await test('Three synchronous ArrowDown events each move one slot', async () => {
	await gotoPage('basic');
	const result = await page.evaluate(() => {
		const el = document.querySelector('[data-id="id-1"]');
		el.focus();
		window.__pressKey(' ', el);
		for (let i = 0; i < 3; i++) window.__pressKey('ArrowDown', el);
		const changes = window.__events.filter((e) => e.name === 'change').map((e) => e.newIndex);
		window.__pressKey(' ', el);
		const end = window.__events.find((e) => e.name === 'end');
		return { order: window.__order(), changes, end: end && [end.oldIndex, end.newIndex] };
	});
	assert.deepEqual(result.order, ['id-2', 'id-3', 'id-4', 'id-1', 'id-5']);
	assert.deepEqual(result.changes, [1, 2, 3]);
	assert.deepEqual(result.end, [0, 3]);
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 4. Store persistence + reload restores the new default order.
await test('Drop persists order via store and reload restores it', async () => {
	await gotoPage('store', '&reset=1');
	await focusId('id-1');
	await press('Space');
	await press('ArrowDown');
	await press('ArrowDown');
	expectOrder(await order(), ['id-2', 'id-3', 'id-1', 'id-4', 'id-5']);
	await press('Space');

	const stored = await page.evaluate(() => window.__lastStored);
	assert.deepEqual(stored, ['id-2', 'id-3', 'id-1', 'id-4', 'id-5'], 'store.set received new order');
	const ls = await page.evaluate(() => localStorage.getItem('kb-order-store-v1'));
	assert.equal(ls, JSON.stringify(['id-2', 'id-3', 'id-1', 'id-4', 'id-5']));

	// Next page visit: the stored default order is applied.
	await gotoPage('store');
	expectOrder(await order(), ['id-2', 'id-3', 'id-1', 'id-4', 'id-5'], 'restored after reload');
	const endEvents = await events();
	assert.equal(endEvents.length, 0, 'restore itself does not fire drag events');
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 5. Page with the spill/revert plugin enabled: Space must not crash and the
//    keyboard order must stand (no spill revert on keyboard drop).
await test('revertOnSpill page: keyboard flow works and does not spill-revert', async () => {
	await gotoPage('spill', '&count=8');
	await focusId('id-2');
	await press('Space');
	assert.equal(await chosen('id-2'), true);
	for (let i = 0; i < 4; i++) {
		await press('ArrowDown');
	}
	const moved = await order();
	assert.equal(moved.indexOf('id-2'), 5, 'id-2 moved from slot 1 to slot 5');
	await press('Space');
	expectOrder(await order(), moved, 'order kept after drop');

	const evts = await events();
	assert.ok(evts.some((e) => e.name === 'end'), 'end fired');
	assert.ok(!evts.some((e) => e.name === 'spill'), 'no spill detected for keyboard drop');
	const end = evts.find((e) => e.name === 'end');
	assert.deepEqual([end.oldIndex, end.newIndex], [1, 5], 'end indices on spill page');
	assert.deepEqual(pageErrors, [], 'no page errors on spill page');
	assert.deepEqual(await harnessErrors(), [], 'no harness errors on spill page');
});

// 6. After a completed swap focus stays and keys work again without a mouse click.
await test('Focus remains after drop and keyboard works immediately again', async () => {
	await gotoPage('basic');
	await focusId('id-3');
	await press('Space');
	await press('ArrowDown');
	expectOrder(await order(), ['id-1', 'id-2', 'id-4', 'id-3', 'id-5']);
	await press('Space');
	assert.equal(await activeId(), 'id-3', 'focus after first drop');

	// Second adjustment, no mouse interaction in between.
	await press('Space');
	assert.equal(await chosen('id-3'), true, 're-pickup works');
	await press('ArrowUp');
	expectOrder(await order(), ['id-1', 'id-2', 'id-3', 'id-4', 'id-5'], 'moved back one slot');
	await press('Space');

	const ends = (await events()).filter((e) => e.name === 'end');
	assert.equal(ends.length, 2, 'two completed keyboard drags');
	assert.deepEqual([ends[0].oldIndex, ends[0].newIndex], [2, 3]);
	assert.deepEqual([ends[1].oldIndex, ends[1].newIndex], [3, 2]);
	assert.equal(await activeId(), 'id-3');
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 7. Escape cancels and restores the original order.
await test('Escape cancels keyboard drag and reverts order', async () => {
	await gotoPage('basic');
	await focusId('id-1');
	await press('Space');
	await press('ArrowDown');
	await press('ArrowDown');
	expectOrder(await order(), ['id-2', 'id-3', 'id-1', 'id-4', 'id-5']);
	await press('Escape');
	expectOrder(await order(), ['id-1', 'id-2', 'id-3', 'id-4', 'id-5'], 'reverted after Escape');
	assert.equal(await activeId(), 'id-1', 'focus restored to item');
	const evts = await events();
	const end = evts.find((e) => e.name === 'end');
	assert.ok(end, 'end fired on cancel');
	assert.equal(end.newIndex, end.oldIndex, 'cancel reports same index');
	assert.ok(!evts.some((e) => e.name === 'update'), 'no update event on cancel');
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 8. Horizontal list uses Left/Right along the detected axis.
await test('Horizontal list moves with ArrowRight', async () => {
	await gotoPage('horizontal');
	await focusId('id-1');
	await press('Space');
	await press('ArrowRight');
	await press('ArrowRight');
	expectOrder(await order(), ['id-2', 'id-3', 'id-1', 'id-4', 'id-5']);
	await press('Space');
	const end = (await events()).find((e) => e.name === 'end');
	assert.deepEqual([end.oldIndex, end.newIndex], [0, 2]);
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 9. Filtered item cannot be picked up; normal item still works.
await test('Filtered item is not keyboard-draggable', async () => {
	await gotoPage('filter');
	await focusId('id-3');
	await press('Space');
	const evts1 = await events();
	assert.ok(evts1.some((e) => e.name === 'filter'), 'filter event fired');
	assert.ok(!evts1.some((e) => e.name === 'choose'), 'no choose for filtered item');
	expectOrder(await order(), ['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);

	await focusId('id-1');
	await press('Space');
	await press('ArrowDown');
	expectOrder(await order(), ['id-2', 'id-1', 'id-3', 'id-4', 'id-5']);
	await press('Space');
	const end = (await events()).filter((e) => e.name === 'end').pop();
	assert.deepEqual([end.oldIndex, end.newIndex], [0, 1]);
	assert.deepEqual(pageErrors, [], 'no page errors');
});

// 10. Destroy removes tabindex and the key listener.
await test('destroy() cleans keyboard affordances', async () => {
	await gotoPage('basic');
	await page.evaluate(() => window.__sortable.destroy());
	assert.deepEqual(await page.evaluate(() => window.__tabIndexes()), [null, null, null, null, null]);
	await focusId('id-1');
	await press('Space');
	const evts = await events();
	assert.ok(!evts.some((e) => e.name === 'choose'), 'keydown listener removed');
	assert.equal(await page.evaluate(() => !!Sortable.get(document.getElementById('list'))), false);
});

// 11. Mouse pointer drag still works through the same bundle (sanity).
await test('Mouse drag regression (pointer path)', async () => {
	await gotoPage('basic');
	const box0 = await page.locator('[data-id="id-1"]').boundingBox();
	const box2 = await page.locator('[data-id="id-3"]').boundingBox();
	await page.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2);
	await page.mouse.down();
	await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2, { steps: 12 });
	await page.waitForTimeout(150);
	await page.mouse.up();
	await page.waitForTimeout(150);
	const o = await order();
	// Dragging Item 1 onto Item 3 settles with Item 1 around slot 2.
	assert.ok(o.indexOf('id-1') >= 1 && o.indexOf('id-1') <= 2, 'mouse drag reordered: ' + o.join(','));
	const ends = (await events()).filter((e) => e.name === 'end');
	assert.ok(ends.length >= 1, 'pointer end event fired');
	assert.deepEqual(pageErrors, [], 'no page errors');
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
