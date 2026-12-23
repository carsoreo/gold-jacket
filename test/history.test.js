import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory, headToHead, rivalryGroup } from '../src/history.js';

const team = (id, manager, rank, wins, losses, pf, pa) => ({ id, name: `${manager}'s team`, manager, rank, wins, losses, ties: 0, pf, pa });
const g = (a, ap, b, bp) => [{ team: a, points: ap }, { team: b, points: bp }];
const seasons = [
  { year: 2024, playoffStart: 3, teams: [team(1, 'Ann', 1, 2, 0, 300, 200), team(2, 'Bob', 2, 0, 2, 200, 300)],
    weeks: [{ week: 1, games: [g(1, 150, 2, 90)] }, { week: 2, games: [g(1, 150, 2, 110)] }, { week: 3, games: [g(2, 120, 1, 119.5)] }] },
  { year: 2025, playoffStart: 3, teams: [team(5, 'Bob', 1, 1, 0, 100, 80), team(6, 'AnnCommish', 2, 0, 1, 80, 100)],
    weeks: [{ week: 1, games: [g(5, 100, 6, 80)] }, { week: 2, games: [g(5, 0, 6, 0)] }, { week: 3, games: [g(5, 0, 6, 0)] }] },
];

test('history: titles, aliases, unfinished seasons and records', () => {
  const h = buildHistory(seasons, { AnnCommish: 'Ann' });
  const ann = h.managers.find((m) => m.manager === 'Ann');
  assert.deepEqual(ann.titles, [2024]);
  assert.equal(ann.seasons, 2);
  assert.equal(h.seasons[1].complete, false); // 0-0 weeks are unplayed
  assert.equal(h.seasons[1].champion, null);
  assert.equal(h.records.highScores[0].points, 150);
  assert.equal(h.records.closest[0].margin, 0.5);
  assert.equal(h.records.closest[0].playoff, true);
  assert.equal(h.records.blowouts[0].margin, 60);
  assert.equal(h.records.shootouts[0].total, 260); // 150 + 110
  assert.equal(h.records.winStreaks[0].length, 2); // playoff loss doesn't break a regular-season streak
  assert.equal(h.awards[0].bum.manager, 'Bob');
});

test('head to head counts every meeting from one side, skipping a week still in progress', () => {
  const r = headToHead(buildHistory(seasons, { AnnCommish: 'Ann' }), 'Bob', 'Ann');
  assert.deepEqual([r.wins, r.losses, r.ties], [1, 2, 0]); // 2025 week 1 is the unfinished season's latest week
});

test("draft names lose the team and position Yahoo adds for the current season", () => {
  const s = { ...seasons[0], draft: [{ round: 1, pick: 1, player: 'Jeremiyah Love (Ari - RB)', team: 1 }, { round: 1, pick: 2, player: 'Amon-Ra St. Brown (Det - WR)', team: 2 }] };
  assert.deepEqual(buildHistory([s]).seasons[0].draft.map((d) => d.player), ['Jeremiyah Love', 'Amon-Ra St. Brown']);
});

test('an unfinished season keeps the weeks the collector marked final', () => {
  const live = { ...seasons[1], finalThrough: 1 }; // 2025 in the fixture: week 1 played and final
  assert.deepEqual(buildHistory([live]).seasons[0].games.map((g) => g.week), [1]);
  const unknown = { ...seasons[1] };
  assert.deepEqual(buildHistory([unknown]).seasons[0].games.map((g) => g.week), []); // latest week left out
});

test('streaks carry across seasons, skip playoff games, and the latest one is still active', () => {
  const two = [
    { year: 2024, playoffStart: 3, teams: [team(1, 'Ann', 2, 1, 1, 190, 195), team(2, 'Bob', 1, 1, 1, 195, 190)],
      weeks: [{ week: 1, games: [g(1, 90, 2, 100)] }, { week: 2, games: [g(1, 100, 2, 95)] }, { week: 3, games: [g(1, 80, 2, 120)] }] },
    { year: 2025, playoffStart: 3, teams: [team(1, 'Ann', 1, 2, 0, 215, 200), team(2, 'Bob', 2, 0, 2, 200, 215)],
      weeks: [{ week: 1, games: [g(1, 110, 2, 100)] }, { week: 2, games: [g(1, 105, 2, 100)] }, { week: 3, games: [g(1, 90, 2, 90)] }] },
  ];
  const h = buildHistory(two);
  assert.deepEqual(h.records.winStreaks[0], { manager: 'Ann', length: 3, from: '2024 W2', to: '2025 W2', active: true });
  assert.deepEqual([h.records.loseStreaks[0].manager, h.records.loseStreaks[0].length], ['Bob', 3]);
  // A tie is nobody's win: it counts as a tie head to head and isn't the "closest game".
  const r = headToHead(h, 'Ann', 'Bob');
  assert.deepEqual([r.wins, r.losses, r.ties], [3, 2, 1]);
  assert.equal(h.records.closest[0].margin, 5);
});

test('rivalry group: best record in games among the group wins the season, points in those games break a tie, playoffs count', () => {
  const four = [team(1, 'Ann', 1, 0, 0, 0, 0), team(2, 'Bob', 2, 0, 0, 0, 0), team(3, 'Cat', 3, 0, 0, 0, 0), team(4, 'Dan', 4, 0, 0, 0, 0)];
  const h = buildHistory([
    { year: 2024, playoffStart: 3, teams: four, weeks: [ // each goes 1-1; Cat's playoff win counts and her points decide it
      { week: 1, games: [g(1, 100, 2, 90), g(3, 80, 4, 120)] },
      { week: 2, games: [g(2, 110, 3, 100), g(1, 95, 4, 70)] },
      { week: 3, games: [g(3, 130, 1, 120), g(2, 50, 4, 60)] }] },
    { year: 2025, playoffStart: 3, finalThrough: 1, teams: four, weeks: [ // in progress: Ann leads, no title yet
      { week: 1, games: [g(1, 100, 2, 99)] }, { week: 2, games: [g(1, 0, 2, 0)] }, { week: 3, games: [g(1, 0, 2, 0)] }] },
    { year: 2026, playoffStart: 2, teams: four, weeks: [{ week: 1, games: [g(1, 100, 2, 100), g(3, 90, 4, 80)] }] }, // dead even
  ]);
  const b = rivalryGroup(h, ['Ann', 'Bob', 'Cat']);
  assert.deepEqual(b.seasons.map((s) => [s.year, s.complete, s.leader]), [[2024, true, 'Cat'], [2025, false, 'Ann'], [2026, true, null]]);
  assert.deepEqual(b.seasons[0].rows.map((r) => [r.manager, r.wins, r.losses, r.pf]), [['Ann', 1, 1, 220], ['Bob', 1, 1, 200], ['Cat', 1, 1, 230]]);
  assert.deepEqual(b.allTime.map((r) => [r.manager, r.titles, `${r.wins}-${r.losses}-${r.ties}`]), [['Cat', [2024], '1-1-0'], ['Ann', [], '2-1-1'], ['Bob', [], '1-2-1']]);
  assert.deepEqual(rivalryGroup(h, ['Ann', 'Dan', 'Zed']).seasons.map((s) => s.year), [2024]); // only seasons where two of them met
});

test('a season is complete only once its last scheduled week is final', () => {
  const week = (w) => ({ week: w, games: [g(1, 100 + w, 2, 90)] });
  const s = { year: 2024, playoffStart: 3, playoffTeams: 4, teams: seasons[0].teams, weeks: [1, 2, 3, 4].map(week) };
  const status = (x) => { const [r] = buildHistory([x]).seasons; return [r.complete, r.champion?.manager ?? null, r.games.map((y) => y.week)]; };
  assert.deepEqual(status({ ...s, finalThrough: 4 }), [true, 'Ann', [1, 2, 3, 4]]);
  // The title game is being played: its partial score doesn't count and nobody is champion yet.
  assert.deepEqual(status({ ...s, finalThrough: 3 }), [false, null, [1, 2, 3]]);
  // Only the weeks played so far are listed: two playoff rounds for four teams end in week 4.
  assert.deepEqual(status({ ...s, weeks: s.weeks.slice(0, 3), finalThrough: 3 }), [false, null, [1, 2, 3]]);
  // Without finalThrough (older collections), a scored last week still finishes the season.
  assert.equal(status(s)[0], true);
});

test('best regular seasons go by win percentage, then points', () => {
  const row = (year, wins, losses, ties, pf) => ({ year, playoffStart: 2, teams: [{ ...team(1, `M${year}`, 1, wins, losses, pf, 0), ties }], weeks: [{ week: 1, games: [] }, { week: 2, games: [g(1, 1, 1, 0)] }] });
  const h = buildHistory([row(2021, 10, 4, 0, 1700), row(2022, 10, 3, 0, 1600), row(2023, 9, 3, 2, 1500), row(2024, 10, 4, 0, 1800)]);
  assert.deepEqual(h.records.bestRecords.map((t) => t.year), [2022, 2024, 2021, 2023]); // .769, then three at .714 by points
});
