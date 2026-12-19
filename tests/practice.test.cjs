const test = require('node:test');
const assert = require('node:assert/strict');
const { bank, sets } = require('../docs/bank.js');
Object.assign(globalThis, { bank, sets });
const { fresh, start, check, next, daily, dateKey, restore } = require('../docs/model.js');

test('Every question has four distinct options and a valid explanation', () => {
  assert.equal(Object.keys(bank).length, 20);
  for (const q of Object.values(bank)) {
    assert.equal(new Set(q.choices).size, 4);
    assert.ok(q.choices[q.answer] && q.why);
  }
});

test('Daily practice contains four subjects and no duplicates across a year of dates', () => {
  for (let i = 1; i <= 366; i++) {
    const ids = daily(new Date(2026, 0, i, 0, 1));
    assert.deepEqual(ids, daily(new Date(2026, 0, i, 23, 59)));
    assert.equal(new Set(ids).size, 5);
    assert.equal(new Set(ids.map(id => bank[id].subject)).size, 4);
  }
});

test('An empty set, an unknown question and an overlapping session cannot start', () => {
  const s = fresh();
  assert.equal(start(s, 'test', []), false);
  assert.equal(start(s, 'test', ['missing']), false);
  assert.equal(start(s, 'test', ['math0']), true);
  assert.equal(start(s, 'other', ['math1']), false);
  assert.equal(check(s), false);
  assert.equal(next(s), undefined);
  assert.equal(s.active.name, 'test');
});

test('Reload before and after checking cannot duplicate a score', () => {
  const d = new Date(2026, 11, 31, 23, 59);
  let s = fresh();
  start(s,'test',['math0']);
  s.active.choice = 0;
  s = restore(JSON.stringify(s));
  assert.equal(s.active.choice, 0);
  assert.equal(check(s,d), true);
  s = restore(JSON.stringify(s));
  assert.equal(check(s,d), false);
  assert.equal(s.days[dateKey(d)], 1);
  assert.equal(next(s,d).score, 0);
  assert.equal(next(s,d), undefined);
  assert.equal(s.history.length, 1);
});

test('A correction removes only the matching mistake and preserves earlier results', () => {
  const s = fresh();
  start(s, 'math', ['math0','math1','math2','math3','math4']);
  for (const choice of [0,0,2,3,1]) {
    s.active.choice = choice;
    check(s);
    next(s);
  }
  assert.equal(s.history[0].score, 4);
  assert.deepEqual(s.wrong, ['math0']);
  start(s, 'retry', s.wrong);
  s.active.choice = 1;
  check(s);
  assert.equal(next(s).score, 1);
  assert.deepEqual(s.wrong, []);
  assert.equal(s.history[1].score, 4);
  assert.equal(s.seen.length, 5);
  assert.equal(s.days[dateKey()], 6);
});

test('Invalid storage and unknown saved question IDs are detected', () => {
  assert.throws(() => restore('not-json'));
  assert.throws(() => restore(JSON.stringify({...fresh(), wrong:['retired']})));
});

test('Keep the 100 latest attempts even after repeated retries', () => {
  const s = fresh();
  for(let i=0;i<101;i++){
    start(s,String(i),['math0']);
    s.active.choice = 0;
    check(s);
    next(s);
  }
  assert.deepEqual(s.wrong,['math0']);
  assert.equal(s.history.length,100);
  assert.equal(s.history.at(-1).name,'1');
});
