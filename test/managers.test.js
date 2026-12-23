import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory } from '../src/history.js';
import { luckIndex, lineupAccuracy, bestLineup } from '../src/managers.js';

const team = (id, manager, rank) => ({ id, name: `${manager} FC`, manager, rank, wins: 1, losses: 1, ties: 0, pf: 200, pa: 200 });
const teams = [team(1, 'Ann', 1), team(2, 'Bob', 2), team(3, 'Cy', 3), team(4, 'Di', 4)];

test('luck is real wins minus the wins a score earns against the whole league', () => {
  // Bob has the second-best score both weeks but meets the top scorer both times; Cy wins twice with the third-best score.
  const season = { year: 2024, playoffStart: 3, draft: [], teams, weeks: [1, 2].map((week) => ({ week, games: [
    [{ team: 1, points: 120 }, { team: 2, points: 110 }], [{ team: 3, points: 90 }, { team: 4, points: 80 }]] })) };
  const l = luckIndex(buildHistory([season]));
  const row = (m) => l.managers.find((r) => r.manager === m);
  assert.deepEqual([row('Bob').wins, row('Bob').expected, row('Bob').luck], [0, 1.33, -1.33]);
  assert.deepEqual([row('Cy').wins, row('Cy').expected, row('Cy').luck], [2, 0.67, 1.33]);
  assert.equal(row('Ann').luck, 0); // top score every week, won every week
  assert.deepEqual([l.luckiest[0].manager, l.unluckiest[0].manager, l.luckiest[0].year], ['Cy', 'Bob', 2024]);
  assert.equal(row('Ann').allPct, 1);
});

test('the best lineup fills single positions first, then flex with the best player left', () => {
  const p = (name, pos, points, slot = 'BN') => ({ name, pos, points, slot });
  const picked = bestLineup(['W/R/T', 'RB', 'WR'], [p('R1', 'RB', 10), p('R2', 'RB', 30), p('W1', 'WR', 5), p('T1', 'TE', 20), p('Q1', 'QB', 99), p('Mystery', 'UNK', 50)]);
  assert.deepEqual(picked.map((x) => x.name).toSorted(), ['R2', 'T1', 'W1']); // a QB or an unknown position never fills a W/R/T
});

test('Sleeper flex slots take the same positions as the Yahoo ones', () => {
  const p = (name, pos, points) => ({ name, pos, points });
  assert.deepEqual(bestLineup(['RB', 'FLEX', 'SUPER_FLEX'], [p('R1', 'RB', 10), p('W1', 'WR', 30), p('Q1', 'QB', 25), p('K1', 'K', 40)]).map((x) => x.name).sort(), ['Q1', 'R1', 'W1']);
});

test('lineup accuracy: share of the best lineup, the player who should have started, and losses the bench would have won', () => {
  const season = { year: 2024, playoffStart: 3, draft: [], teams: teams.slice(0, 2), weeks: [1, 2].map((week) => ({ week, games: [[{ team: 1, points: week === 1 ? 30 : 60 }, { team: 2, points: 50 }]] })) };
  const lineups = { 2024: [
    // Week 1: Ann starts Dud (10) over Stud (40) and loses 30-50; the right call wins 60-50.
    { w: 1, t: 1, p: [[1, 'Dud', 'RB', 10], [2, 'Flexer', 'W/R/T', 20], [3, 'Stud', 'BN', 40], [4, 'Hurt', 'IR', 99]] },
    { w: 1, t: 2, p: [[5, 'Solid', 'RB', 30], [6, 'Other', 'W/R/T', 20]] },
    { w: 2, t: 1, p: [[3, 'Stud', 'RB', 40], [2, 'Flexer', 'W/R/T', 20], [1, 'Dud', 'BN', 10]] },
    { w: 2, t: 2, p: [[5, 'Solid', 'RB', 30], [6, 'Other', 'W/R/T', 20]] },
  ] };
  const a = lineupAccuracy(buildHistory([season]), lineups);
  const ann = a.managers.find((m) => m.manager === 'Ann');
  assert.deepEqual([ann.weeks, ann.perfect, ann.benchLosses, ann.leftPerWeek], [2, 1, 1, 15]);
  assert.equal(Math.round(ann.pct * 1000), 750); // 90 of a possible 120
  assert.deepEqual(a.worst[0], { year: 2024, week: 1, manager: 'Ann', actual: 30, best: 60, left: 30, sat: { name: 'Stud', points: 40 }, benchLoss: true });
  assert.equal(a.managers[0].manager, 'Bob'); // perfect both weeks
  assert.equal(a.benchLosses.length, 1);
});

test('a player who can start in two places goes where the lineup scores most', () => {
  // Hybrid is a TE who was started at QB. Taking the QB slot would bench the real QB for a weaker TE.
  const p = (name, pos, points, slot = 'BN') => ({ name, pos, points, slot });
  const picked = bestLineup(['QB', 'TE'], [p('Hybrid', 'TE', 25, 'QB'), p('Passer', 'QB', 24), p('Blocker', 'TE', 5, 'TE')]);
  assert.deepEqual(picked.map((x) => x.name).toSorted(), ['Hybrid', 'Passer']);
});
