import { Selector } from 'testcafe';
fixture `probe`
	.page `../tests/single-list.html`;
test('loads and sortable exists', async t => {
	const n = await Selector('#list1 > div').count;
	await t.expect(n).eql(5);
	const has = await t.eval(() => typeof Sortable !== 'undefined' && !!Sortable.get(document.getElementById('list1')));
	await t.expect(has).ok();
	const ti = await t.eval(() => Array.from(document.querySelectorAll('#list1 > div')).map(e => e.getAttribute('tabindex')));
	console.log('TABINDEX', JSON.stringify(ti));
});
