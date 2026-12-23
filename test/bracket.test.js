import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory } from '../src/history.js';
import { bracket } from '../scripts/bracket.js';

const names = ['Ann', 'Bob', 'Cat', 'Dee', 'Eve', 'Fay'];
// Six teams, final ranks 1 to 6 in order. Weeks 1 and 2 are regular season, the playoffs start in week 3.
function season(playoffs, over = {}) {
  const teams = names.map((manager, i) => ({ id: i + 1, name: `${manager} FC`, manager, rank: i + 1, wins: 1, losses: 1, ties: 0, pf: 100, pa: 100 }));
  const week = (n, games) => ({ week: n, games: games.map(([a, pa, b, pb]) => [{ team: names.indexOf(a) + 1, points: pa }, { team: names.indexOf(b) + 1, points: pb }]) });
  const early = [['Ann', 90, 'Bob', 80]];
  return buildHistory([{ year: 2025, playoffStart: 3, teams, weeks: [week(1, early), week(2, early), ...playoffs.map((g, i) => week(3 + i, g))], draft: [], ...over }]).seasons[0];
}
const quarters = [['Fay', 70, 'Bob', 90], ['Dee', 95, 'Eve', 60]];
const semis = [['Ann', 100, 'Dee', 80], ['Cat', 70, 'Bob', 75], ['Eve', 50, 'Fay', 40]];
const finals = [['Bob', 99, 'Ann', 101], ['Dee', 60, 'Cat', 88]];

test('follows both finalists back to the opening round, byes included', () => {
  const b = bracket(season([quarters, semis, finals]));
  assert.deepEqual(b.rounds.map((r) => r.map((s) => s.bye ? `${s.bye} bye` : s.sides.map((x) => `${x.manager} ${x.points}`).join(' - '))), [
    ['Ann bye', 'Dee 95 - Eve 60', 'Bob 90 - Fay 70', 'Cat bye'],
    ['Ann 100 - Dee 80', 'Bob 75 - Cat 70'],
    ['Ann 101 - Bob 99'],
  ]);
  assert.deepEqual(b.third.sides.map((x) => x.manager), ['Cat', 'Dee']);
});

test('gives no bracket when the results do not add up to one', () => {
  assert.equal(bracket(season([quarters, semis, [['Ann', 90, 'Cat', 80]]])), null, '1st and 2nd never met in the last week');
  assert.equal(bracket(season([quarters, [['Ann', 100, 'Dee', 80], ['Cat', 80, 'Bob', 75]], finals])), null, 'a finalist lost the semi-final');
  assert.equal(bracket(season([quarters, [['Ann', 90, 'Bob', 85]], finals])), null, 'a final played over two weeks');
  assert.equal(bracket(season([quarters, semis, [['Bob', 0, 'Ann', 0]]])), null, 'the season is not over');
});

test('leaves third place out unless the beaten semi-finalists played for it', () => {
  assert.equal(bracket(season([quarters, semis, [finals[0]]])).third, null);
});
