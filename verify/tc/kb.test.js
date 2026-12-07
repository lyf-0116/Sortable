import { Selector } from 'testcafe';

fixture `Keyboard sorting via TestCafe`
	.page `./keyboard.html`;

const list1 = Selector('#list1');
const spillList = Selector('#spillList');

test('Tab visits every item and Space/Arrows/Space reorder with correct indices', async t => {
	await t.eval(() => document.body.focus());

	const tabSequence = [];
	for (let i = 0; i < 5; i++) {
		await t.pressKey('tab');
		tabSequence.push(await t.eval(() => document.activeElement.getAttribute('data-id')));
	}
	await t.expect(tabSequence).eql(['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);

	await t.click(list1.child(0));
	await t.pressKey('space');
	await t.expect(list1.child(0).hasClass('sortable-chosen')).ok();

	const expected = [
		['id-2', 'id-1', 'id-3', 'id-4', 'id-5'],
		['id-2', 'id-3', 'id-1', 'id-4', 'id-5'],
		['id-2', 'id-3', 'id-4', 'id-1', 'id-5']
	];
	for (let i = 0; i < 3; i++) {
		await t.pressKey('down');
		await t.expect(await t.eval(() => window.__order1())).eql(expected[i]);
		await t.expect(await t.eval(() => document.activeElement.getAttribute('data-id'))).eql('id-1');
	}

	await t.pressKey('space');
	await t.expect(await t.eval(() => window.__order1())).eql(expected[2]);
	await t.expect(await t.eval(() => document.activeElement.getAttribute('data-id'))).eql('id-1');

	const end = await t.eval(() => window.__events.filter(e => e.name === 'end').pop());
	await t.expect([end.oldIndex, end.newIndex]).eql([0, 3]);
	const changes = await t.eval(() => window.__events.filter(e => e.name === 'change').map(e => e.newIndex));
	await t.expect(changes).eql([1, 2, 3]);
	await t.expect(await t.eval(() => window.__errors)).eql([]);
});

test('Escape reverts and focus stays on the item', async t => {
	await t.click(list1.child(0));
	await t.pressKey('space');
	await t.pressKey('down');
	await t.pressKey('down');
	await t.expect(await t.eval(() => window.__order1())).eql(['id-2', 'id-3', 'id-1', 'id-4', 'id-5']);
	await t.pressKey('esc');
	await t.expect(await t.eval(() => window.__order1())).eql(['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);
	await t.expect(await t.eval(() => document.activeElement.getAttribute('data-id'))).eql('id-1');
	await t.expect(await t.eval(() => window.__errors)).eql([]);
});

test('revertOnSpill page: Space keys work without errors or spill revert', async t => {
	await t.click(spillList.child(1));
	await t.pressKey('space');
	await t.expect(spillList.child(1).hasClass('sortable-chosen')).ok();
	for (let i = 0; i < 4; i++) {
		await t.pressKey('down');
	}
	const order = await t.eval(() => window.__order2());
	await t.expect(order.indexOf('id-2')).eql(5);
	await t.pressKey('space');
	await t.expect(await t.eval(() => window.__order2())).eql(order);
	await t.expect(await t.eval(() => window.__spillCount)).eql(0);
	await t.expect(await t.eval(() => window.__errors)).eql([]);
});

test('arrows keep working after a completed swap without a mouse click', async t => {
	await t.click(list1.child(2));
	await t.pressKey('space');
	await t.pressKey('down');
	await t.pressKey('space');
	await t.expect(await t.eval(() => document.activeElement.getAttribute('data-id'))).eql('id-3');

	await t.pressKey('space');
	await t.pressKey('up');
	await t.pressKey('space');
	await t.expect(await t.eval(() => window.__order1())).eql(['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);
	const ends = await t.eval(() => window.__events.filter(e => e.name === 'end').length);
	await t.expect(ends).eql(2);
	await t.expect(await t.eval(() => window.__errors)).eql([]);
});
