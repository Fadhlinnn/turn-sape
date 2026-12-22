// Run with: node test/rota.test.js
const assert = require('assert'), R = require('../docs/rota.js');
const people = () => Object.fromEntries('abcdefgh'.split('').map(i => [i, { name: i }]));
const S = (extra = {}) => ({ people: people(), order: 'abcdefgh'.split(''), chores: { trash: { name: 'Trash', every: 1, start: '2026-12-01' } }, ...extra });
const done = (by, who = by) => ({ done: { by, who, at: 1 } });
const who = (s, slots, today, n = 12) => R.plan(s, slots, today).trash.list.slice(0, n).map(t => t.who).join('');
const test = (name, f) => { f(); console.log('ok  ' + name) };

test('goes round the list', () => assert.equal(who(S(), {}, '2026-12-01'), 'abcdefghabcd'));
test('missed: it stays yours until you do it, then the list carries on', () => {
  assert.equal(who(S(), {}, '2026-12-02', 5), 'aacde');
  assert.equal(who(S(), {}, '2026-12-03', 5), 'aaade');
  assert.equal(who(S(), { 'trash_2026-12-02': done('a') }, '2026-12-03', 5), 'aacde');
});
test('covered: you take their next turn, once', () => assert.equal(who(S(), { 'trash_2026-12-01': done('c', 'a') }, '2026-12-02', 12), 'abadefghabcd'));
test('covering each other cancels out', () => assert.equal(who(S(), { 'trash_2026-12-01': done('b', 'a'), 'trash_2026-12-02': done('a', 'a') }, '2026-12-03', 10), 'aacdefghab'));
test('swap counts for both nights', () => assert.equal(who(S(), { 'trash_2026-12-01': { over: 'd' }, 'trash_2026-12-04': { over: 'a' } }, '2026-12-01', 5), 'dbcae'));
test('away people are passed over, and the one with least steps in', () => {
  const s = S(); s.people.b.away = { x: { from: '2026-12-02', to: '2026-12-10' } };
  const l = R.plan(s, {}, '2026-12-01').trash.list;
  assert.notEqual(l[1].who, 'b'); assert.equal(l[1].why, 'away'); assert.ok(l.filter(t => t.date <= '2026-12-10').every(t => t.who !== 'b'));
});
test('everyone away: the list still works', () => { const s = S(); for (const p of Object.values(s.people)) p.away = { x: { from: '2026-12-01', to: '2026-12-31' } }; assert.equal(who(s, {}, '2026-12-01', 3), 'abc') });
test('every 2 weeks stays open and late until the next one', () => {
  const s = S({ chores: { mop: { name: 'Mop', every: 14, start: '2026-12-05' } } });
  let c = R.current(R.plan(s, {}, '2026-12-09').mop.list, '2026-12-09'); assert.equal(c.date, '2026-12-05'); assert.equal(c.late, 4);
  c = R.current(R.plan(s, {}, '2026-12-19').mop.list, '2026-12-19'); assert.equal(c.date, '2026-12-19'); assert.equal(c.who, 'a');
  c = R.current(R.plan(s, { 'mop_2026-12-05': done('a') }, '2026-12-09').mop.list, '2026-12-09'); assert.equal(c.date, '2026-12-19'); assert.equal(c.who, 'b');
});
test('a ticked night does not change when the list is edited', () => { const s = S(); s.order.reverse(); assert.equal(who(s, { 'trash_2026-12-01': done('a') }, '2026-12-02', 2)[0], 'a') });
test('someone who moved out is skipped', () => { const s = S(); delete s.people.b; assert.equal(who(s, { 'trash_2026-12-01': done('b') }, '2026-12-02', 4), 'acde') });
test('a job can have its own order, and pairs stay together', () => {
  const s = S({ chores: { sweep: { name: 's', every: 14, start: '2026-12-05', order: ['e', 'h', 'd', 'b', 'c', 'a', 'g', 'f'] }, mop: { name: 'm', every: 14, start: '2026-12-05', order: ['c', 'a', 'g', 'f', 'e', 'h', 'd', 'b'] } } });
  const p = R.plan(s, {}, '2026-12-01', 120), w = c => p[c].list.map(t => t.who).join('');
  assert.equal(w('sweep').slice(0, 8), 'ehdbcagf'); assert.equal(w('mop').slice(0, 8), 'cagfehdb');
  s.people.z = { name: 'z' }; s.order.push('z'); assert.equal(R.plan(s, {}, '2026-12-01', 130).sweep.list[8].who, 'z');
});
test('weekly timetable: same week and day, same person, across months', () => {
  const grid = Array.from({ length: 28 }, (_, i) => 'abcdefgh'[i % 8]);
  const s = S({ chores: { trash: { name: 'T', every: 1, weekly: true, order: grid, start: '2026-12-22', offset: R.place(4, '2026-12-22') } } });
  const slots = {}; for (let d = '2026-12-22'; d < '2027-02-28'; d = R.add(d, 1)) { const t = R.plan(s, slots, d, 0).trash.list.at(-1); slots[t.key] = done(t.who) }
  const l = Object.fromEntries(R.plan(s, slots, '2027-02-28').trash.list.map(t => [t.date, t]));
  assert.equal(l['2026-12-22'].who, 'g'); assert.equal(l['2026-12-22'].week, 4);
  assert.equal(l['2026-12-27'].who, 'd'); assert.equal(l['2026-12-28'].who, 'a'); assert.equal(l['2026-12-28'].week, 1);
  assert.equal(l['2027-01-19'].who, 'g'); assert.equal(R.week(s.chores.trash, '2027-01-19'), 4); // 4 weeks later, another month
  delete s.people.g; assert.ok(s.people[R.plan(s, {}, '2026-12-22').trash.list[0].who]);
});
test('fair shuffle: 7 nights each, every weekday once, once a week, spaced out', () => {
  const o = 'abcdefgh'.split(''), seen = new Set();
  for (let r = 0; r < 25; r++) {
    const g = R.fair(o, { 1: 'g' }, { 5: ['c', 'e'], 19: ['a', 'h'] }); seen.add(g.join(''));
    assert.equal(g.length, 56); assert.equal(g[1], 'g'); assert.ok(!'ce'.includes(g[5]) && !'ah'.includes(g[19]));
    for (const p of o) {
      const at = g.flatMap((x, i) => x === p ? [i] : []);
      assert.equal(at.length, 7); assert.equal(new Set(at.map(i => i % 7)).size, 7); assert.equal(new Set(at.map(i => Math.floor(i / 7))).size, 7);
      at.forEach((x, i) => assert.ok((at[(i + 1) % 7] - x + 56) % 56 >= 4));
    }
  }
  assert.ok(seen.size > 20);
  for (const n of [2, 3, 5, 7, 10]) { const q = Array.from({ length: n }, (_, i) => 'p' + i), g = R.fair(q); q.forEach(p => assert.equal(g.filter(x => x === p).length, 7)) }
});
test('the turn changes at midnight', () => { assert.equal(R.tonight(new Date(2026, 11, 22, 23, 59)), '2026-12-22'); assert.equal(R.tonight(new Date(2026, 11, 23, 0, 0)), '2026-12-23') });
test('streak and score', () => {
  const slots = { 'trash_2026-12-02': done('a'), 'trash_2026-12-03': done('d', 'c') }, p = R.plan(S(), slots, '2026-12-04');
  assert.equal(R.streak(p.trash.list, '2026-12-04'), 2);
  const s = R.score(p, S().order, '2026-12'); assert.deepEqual(s.a, { done: 1, cover: 0, missed: 1 }); assert.deepEqual(s.d, { done: 1, cover: 1, missed: 0 });
});
test('fair over time: 8 people, a year, random misses and covers', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const slots = {}; let today = '2026-12-01', s = S();
  for (let i = 0; i < 360; i++) { const t = R.plan(s, slots, today, 0).trash.list.at(-1); if (rnd() < .9) slots[t.key] = done(rnd() < .15 ? s.order[Math.floor(rnd() * 8)] : t.who, t.who); today = R.add(today, 1) }
  const n = Object.fromEntries(s.order.map(p => [p, 0])); Object.values(slots).forEach(x => n[x.done.by]++);
  const v = Object.values(n); console.log('    turns done by each:', v.join(' ')); assert.ok(Math.max(...v) - Math.min(...v) <= 8);
});
