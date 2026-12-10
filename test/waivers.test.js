import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory } from '../src/history.js';
import { waiverStats } from '../src/waivers.js';

const team = (id, manager, rank) => ({ id, name: `${manager} FC`, manager, rank, wins: 1, losses: 1, ties: 0, pf: 200, pa: 200 });
const season = { year: 2024, playoffStart: 5, draft: [], teams: [team(1, 'Ann', 1), team(2, 'Bob', 2)],
  weeks: [1, 2, 3, 4].map((week) => ({ week, games: [[{ team: 1, points: 100 }, { team: 2, points: 90 }]] })) };
// Ann adds Gem before week 2 (starts him weeks 2-3, 20 a week), drops him before week 4; Bob picks him up and starts him.
// Ann had also started Gem in week 1, before the add: that week must not count for the pickup.
const lineups = { 2024: [1, 2, 3, 4].flatMap((w) => [
  { w, t: 1, p: w < 4 ? [[1, 'Gem', 'RB', 20], [2, 'Sitter', 'BN', 50]] : [[2, 'Sitter', 'RB', 5]] },
  { w, t: 2, p: w < 4 ? [[3, 'Other', 'RB', 10]] : [[1, 'Gem', 'RB', 30]] },
]) };
const moves = { 2024: [
  { date: 'Sep 11, 9:00 am', team: 1, adds: [['Gem', 'RB', 'waivers']], drops: [['Nobody', 'WR']] }, // week 2
  { date: 'Sep 25, 9:00 am', team: 1, adds: [['Sitter', 'RB', 'freeagents']], drops: [['Gem', 'RB']] }, // week 4
  { date: 'Sep 25, 10:00 am', team: 2, adds: [['Gem', 'RB', 'waivers']], drops: [] },
] };

test('pickups count points started after the add; drops count what the player then started elsewhere', () => {
  const w = waiverStats(buildHistory([season]), lineups, moves);
  assert.deepEqual(w.pickups.map((p) => [p.manager, p.name, p.week, p.points]), [['Ann', 'Gem', 2, 40], ['Bob', 'Gem', 4, 30], ['Ann', 'Sitter', 4, 5]]);
  assert.deepEqual(w.drops, [{ year: 2024, week: 4, manager: 'Ann', name: 'Gem', pos: 'RB', points: 30, to: ['Bob'] }]); // Nobody never started again
  assert.deepEqual(w.managers.map((m) => [m.manager, m.moves, m.adds, m.points, m.best.name]), [['Ann', 2, 2, 45, 'Gem'], ['Bob', 1, 1, 30, 'Gem']]);
  assert.equal(waiverStats(buildHistory([season]), lineups, {}), null);
  // Dropped twice: the first drop stops counting at the second, so Bob's 30 is charged once.
  const twice = { 2024: [{ date: 'Sep 11, 9:00 am', team: 1, adds: [], drops: [['Gem', 'RB']] }, ...moves[2024]] };
  assert.deepEqual(waiverStats(buildHistory([season]), lineups, twice).drops.map((d) => [d.week, d.points]), [[4, 30]]);
});
