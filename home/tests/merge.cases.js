// Merge-by-id and commit messages (js/merge.js), and demo date resolution (js/store.js).
import { applyOps, commitMessage } from '../js/merge.js';
import { resolveRelativeDates } from '../js/store.js';

const item = (id, extra = {}) => ({ id, item: id, checked: false, createdAt: '2026-12-19T10:00:00Z', updatedAt: '2026-12-19T10:00:00Z', ...extra });
const doc = (...items) => ({ version: 1, items });

export default [
  ['put adds a new item and replaces an existing one', (a) => {
    const base = doc(item('g_milk'));
    const out = applyOps(base, [
      { op: 'put', item: item('g_eggs', { updatedAt: '2026-12-19T11:00:00Z' }) },
      { op: 'put', item: item('g_milk', { checked: true, updatedAt: '2026-12-19T11:00:00Z' }) },
    ]);
    a.deepEqual(out.items.map((i) => i.id), ['g_milk', 'g_eggs']);
    a.equal(out.items[0].checked, true);
  }],
  ['applyOps never changes its input', (a) => {
    const base = doc(item('g_milk'));
    const before = JSON.stringify(base);
    applyOps(base, [{ op: 'put', item: item('g_milk', { checked: true, updatedAt: '2026-12-19T11:00:00Z' }) }]);
    a.equal(JSON.stringify(base), before);
  }],
  ['phone edit to the same item wins when it is newer', (a) => {
    const remote = doc(item('g_milk', { item: 'Oat milk', updatedAt: '2026-12-19T12:00:00Z' }));
    const out = applyOps(remote, [{ op: 'put', item: item('g_milk', { checked: true, updatedAt: '2026-12-19T11:00:00Z' }) }]);
    a.equal(out.items[0].item, 'Oat milk');
    a.equal(out.items[0].checked, false);
  }],
  ['conflict: phone adds one item while the laptop checks another, both survive', (a) => {
    const remoteAfterPhone = doc(item('g_milk'), item('g_oat', { item: 'Oat milk', updatedAt: '2026-12-19T11:30:00Z' }));
    const laptopOps = [{ op: 'put', item: item('g_milk', { checked: true, updatedAt: '2026-12-19T11:31:00Z' }) }];
    const out = applyOps(remoteAfterPhone, laptopOps);
    a.equal(out.items.length, 2);
    a.equal(out.items.find((i) => i.id === 'g_milk').checked, true);
    a.ok(out.items.find((i) => i.id === 'g_oat'));
  }],
  ['del removes an item, unless it was edited on GitHub after the delete', (a) => {
    const base = doc(item('g_milk'), item('g_eggs', { updatedAt: '2026-12-19T12:00:00Z' }));
    const out = applyOps(base, [
      { op: 'del', id: 'g_milk', at: '2026-12-19T11:00:00Z' },
      { op: 'del', id: 'g_eggs', at: '2026-12-19T11:00:00Z' },
      { op: 'del', id: 'g_gone', at: '2026-12-19T11:00:00Z' },
    ]);
    a.deepEqual(out.items.map((i) => i.id), ['g_eggs']);
  }],
  ['set replaces one settings key and stamps updatedAt', (a) => {
    const out = applyOps({ version: 1, theme: { override: 'auto' }, people: [1] }, [
      { op: 'set', key: 'theme', value: { override: 'halloween' }, at: '2026-12-19T11:00:00Z' },
    ]);
    a.deepEqual(out.theme, { override: 'halloween' });
    a.deepEqual(out.people, [1]);
    a.equal(out.updatedAt, '2026-12-19T11:00:00Z');
  }],
  ['commit message groups names by verb', (a) => {
    const ops = [
      { op: 'put', item: item('a'), label: { verb: 'checked', name: 'milk' } },
      { op: 'put', item: item('b'), label: { verb: 'checked', name: 'eggs' } },
      { op: 'put', item: item('c'), label: { verb: 'added', name: 'bread' } },
      { op: 'put', item: item('a'), label: { verb: 'checked', name: 'milk' } },
    ];
    a.equal(commitMessage('groceries', ops), 'groceries: checked milk, eggs; added bread (laptop)');
  }],
  ['commit message shortens long lists', (a) => {
    const ops = 'abcdefg'.split('').map((n) => ({ op: 'put', item: item(n), label: { verb: 'checked', name: n } }));
    a.equal(commitMessage('groceries', ops, 'kitchen'), 'groceries: checked a, b, c, d, e +2 more (kitchen)');
  }],
  ['demo dates like "@+2" become real dates', (a) => {
    const out = resolveRelativeDates({ items: [{ id: '@+2', due: '@-1', title: '@home' }] }, '2026-12-30');
    a.deepEqual(out, { items: [{ id: '2027-01-01', due: '2026-12-29', title: '@home' }] });
  }],
];
