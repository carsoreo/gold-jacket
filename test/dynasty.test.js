import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leagueType, isStartup } from '../src/league-type.js';
import { parseValues, market, careerShare } from '../src/dynasty-values.js';
import { buildHistory } from '../src/history.js';
import { playerStats } from '../src/players.js';
import { tradeStats } from '../src/trades.js';

test('the league type: said outright, else by Sleeper, else by the keeper marks', () => {
  const s = (type, keeper = false) => ({ type, draft: [{ keeper }] });
  assert.equal(leagueType([s('redraft')], 'dynasty'), 'dynasty');
  assert.equal(leagueType([s('redraft')], 'nonsense'), 'redraft');
  assert.equal(leagueType([s('redraft'), s('dynasty')]), 'dynasty');
  assert.equal(leagueType([s('keeper')]), 'keeper');
  assert.equal(leagueType([s('redraft', true)]), 'keeper'); // marked keepers in a league set up as redraft
  assert.equal(leagueType([s(undefined, true), s(undefined)]), 'keeper'); // Yahoo: the newest season can come unmarked
  assert.equal(leagueType([s(undefined, true), s(undefined), s(undefined)]), 'redraft');
  assert.equal(leagueType([]), 'redraft');
  assert.equal(leagueType([s(undefined, true), s(undefined), { draft: [] }]), 'keeper'); // a new season waiting for its draft
});

const HEAD = '"player","pos","team","ecr_1qb","ecr_2qb","scrape_date"';
const people = Array.from({ length: 250 }, (_, i) => `"Player ${String.fromCharCode(65 + (i % 26))}${'x'.repeat(i % 26)}${'y'.repeat(Math.floor(i / 26))}","RB","NYG",${i + 1},${i + 11},"2026-12-25"`);
const spots = [2027, 2026].flatMap((y) => Array.from({ length: 36 }, (_, i) => `"${y} Pick ${Math.floor(i / 12) + 1}.${String((i % 12) + 1).padStart(2, '0')}","PICK",NA,${20 + i * 5 + (y - 2026) * 100},${15 + i * 5},"2026-12-25"`));

test('the values file is read by column, with the next rookie draft in order', () => {
  const v = parseValues([HEAD, '"Smith, ""Big"" Al","WR",NA,3.5,7,"2026-12-25"', ...people, '"No Rank","WR","NYG",NA,NA,"2026-12-25"'].join('\n'), [HEAD, ...spots, '"2027 Early 1st","PICK",NA,30,25,"2026-12-25"'].join('\r\n'));
  assert.equal(v.date, '2026-12-25');
  assert.deepEqual(v.players[0], ['Smith, "Big" Al', 'WR', 3.5, 7]);
  assert.equal(v.players.length, 251);
  assert.deepEqual([v.picks.length, v.picks[0], v.picks[12]], [36, [20, 15], [80, 75]]);
  assert.throws(() => parseValues('<html>', '404'), /different than expected/);
});

test('ranks become a share of the league: better is worth more, and picks are read between spots', () => {
  const m = market({ date: 'x', players: [['Josh Allen', 'QB', 20, 1], ['Josh Allen', 'LB', 300, 300], ['Marvin Harrison Jr.', 'WR', 30, 40]], picks: [[20, 10], [30, 20]] }, false);
  const two = market({ date: 'x', players: [['Josh Allen', 'QB', 20, 1]], picks: [[20, 10], [30, 20]] }, true);
  assert.equal(m.player('Josh Allen', 'QB'), careerShare(20));
  assert.equal(two.player('Josh Allen', 'QB'), careerShare(1));
  assert.equal(m.player('Josh Allen', 'LB'), careerShare(300));
  assert.equal(m.player('Marvin Harrison', 'FLEX'), careerShare(30)); // no suffix, and a position that isn't known
  assert.equal(m.player('Nobody', 'WR'), 0);
  assert.equal(m.pick(1.5), careerShare(25));
  assert.equal(m.pick(99), careerShare(30));
  assert.ok(careerShare(1) > careerShare(2) && careerShare(300) > 0);
  assert.ok(Math.abs(Array.from({ length: 320 }, (_, i) => careerShare(i + 1)).reduce((a, b) => a + b) - 5.5) < 1e-9);
});

// Four teams, a 44-pick startup in 2025 and a two-round rookie draft in 2026. Team 4 changes hands between them.
const N = 4, names = Array.from({ length: 44 }, (_, i) => `Vet ${'abcdefghijklmnopqrstuvwxyz'[i % 26]}${i >= 26 ? 'z' : ''}`), rookies = ['Rook a', 'Rook b', 'Rook c', 'Rook d', 'Rook e', 'Rook f', 'Rook g', 'Rook h'];
const team = (id, manager, rank) => ({ id, name: `${manager} FC`, manager, rank, wins: 5 - rank, losses: rank, ties: 0, pf: 500 - rank, pa: 400 });
const games = (n) => Array.from({ length: 4 }, (_, w) => ({ week: w + 1, games: w < n ? [[{ team: 1, points: 90 }, { team: 2, points: 80 }], [{ team: 3, points: 85 }, { team: 4, points: 70 }]] : [] }));
const raw = [
  { year: 2025, platform: 'sleeper', type: 'dynasty', playoffStart: 3, playoffTeams: 4, teams: [team(1, 'Ann', 1), team(2, 'Bob', 2), team(3, 'Cat', 3), team(4, 'Dan', 4)], weeks: games(4),
    draft: names.map((player, i) => { const round = Math.floor(i / N) + 1, pick = (i % N) + 1, t = round % 2 ? pick : N + 1 - pick; return { round, pick, player, team: t, from: t }; }) },
  { year: 2026, platform: 'sleeper', type: 'dynasty', playoffStart: 3, playoffTeams: 4, finalThrough: 2, teams: [team(1, 'Ann', 4), team(2, 'Bob', 1), team(3, 'Cat', 2), team(4, 'Eve', 3)], weeks: games(2),
    // Worst first, so team 4 opens. It has traded its 1st to Ann.
    draft: rookies.map((player, i) => ({ round: Math.floor(i / N) + 1, pick: (i % N) + 1, player, team: i ? N - (i % N) : 1, from: N - (i % N) })) },
];
const slots = ['QB', 'RB', 'WR'];
const lineup = (w, t, year) => ({ w, t, p: names.filter((_, i) => i % N === t - 1).map((n, i) => [n, n, slots[i] ?? 'BN', Math.max(0, 25 - i * 4 + (year === 2026 && n === 'Vet a' ? 5 : 0))]) });
const lineups = { 2025: [1, 2, 3, 4].flatMap((w) => [1, 2, 3, 4].map((t) => lineup(w, t, 2025))), 2026: [1, 2].flatMap((w) => [1, 2, 3, 4].map((t) => lineup(w, t, 2026))) };
const values = { date: '2026-12-25', players: [...names.map((n, i) => [n, 'WR', i + 1, i + 1]), ['Hurt Star', 'RB', 5, 5]], picks: Array.from({ length: 24 }, (_, i) => [20 + i * 8, 20 + i * 8]) };
const trades = {
  2025: [{ date: 'Sep 15, 9:00 am', sides: [{ team: 1, players: [], picks: ['2026 Round 1', '2027 Round 2'] }, { team: 4, players: [['Vet z', 'WR']], picks: [] }] }],
  2026: [
    { date: 'Sep 16, 9:00 am', sides: [{ team: 2, players: [['Hurt Star', 'RB']], picks: [] }, { team: 3, players: [['Vet zz', 'WR']], picks: ['2027 Round 1'] }] },
    { date: 'Sep 15, 9:00 am', sides: [{ team: 2, players: [], picks: ['2027 Round 1'] }, { team: 3, players: [], picks: ['2027 Round 2', '2028 Round 2'] }] },
    { date: 'Sep 14, 9:00 am', sides: [{ team: 2, players: [['Vet a', 'WR']], picks: [] }, { team: 3, players: [], picks: ['$50 of waiver budget'] }] },
  ],
};

test('dynasty trades: careers and rookie picks go by the market', () => {
  const T = tradeStats(buildHistory(raw), lineups, trades, { type: 'dynasty', values });
  const [hurt, picks, budget, old] = T.trades;
  const [star] = hurt.sides[0].players;
  assert.equal(star.now, 0);
  assert.ok(star.later > 0); // out for the season, still worth a career
  assert.equal(picks.graded, true); // picks for picks is a real trade here
  assert.equal(budget.graded, false); // nobody can say what waiver budget is worth
  // A used pick shows its spot and rookie. It was Dan's, and Eve took over his team.
  assert.deepEqual([old.sides[0].picks[0].spot, old.sides[0].picks[0].became], ['1.01', 'Rook a']);
  assert.equal(old.sides[0].picks[1].spot, null);
  assert.ok(old.sides[0].picks[0].value > old.sides[0].picks[1].value);
  const value = Object.fromEntries(picks.sides.flatMap((s) => s.picks).map((k) => [`${k.year} ${k.label}`, k.value]));
  assert.ok(value['2027 2027 Round 1'] > value['2027 2027 Round 2']);
  assert.equal(T.pickValues.year, 2027);
  assert.equal(T.pickValues.kept, 0);
  assert.equal(T.pickValues.rounds.length, 2); // the rookie draft's rounds, not the startup's
  assert.equal(T.valuesDate, '2026-12-25');
});

test('a dynasty player counts every season he has scored since the trade', () => {
  const later = tradeStats(buildHistory(raw), lineups, { 2025: [{ date: 'Sep 2, 9:00 am', sides: [{ team: 1, players: [['Vet a', 'QB']], picks: [] }, { team: 2, players: [['Vet b', 'QB']], picks: [] }] }] }, { type: 'dynasty', values });
  const only = tradeStats(buildHistory(raw.slice(0, 1)), lineups, { 2025: [{ date: 'Sep 2, 9:00 am', sides: [{ team: 1, players: [['Vet a', 'QB']], picks: [] }, { team: 2, players: [['Vet b', 'QB']], picks: [] }] }] }, { type: 'dynasty', values });
  assert.ok(later.trades[0].sides[0].players[0].now > only.trades[0].sides[0].players[0].now);
});

test('dynasty drafts: a startup and rookie drafts are told apart, and each comes out even', () => {
  const h = buildHistory(raw), D = playerStats(h, lineups, 10, {}, { type: 'dynasty', values }).drafts;
  assert.deepEqual(h.seasons.map(isStartup), [true, false]);
  assert.deepEqual(Object.keys(D.bySeason), ['2025']); // 2026 isn't over
  assert.equal(D.bySeason[2025].kind, 'startup');
  assert.ok(Math.abs(D.bySeason[2025].picks.reduce((a, p) => a + p.value, 0)) < 1);
  assert.ok(D.bySeason[2025].picks[0].expected > D.bySeason[2025].picks[20].expected);
  assert.equal(D.drafters.length, 4);
});

test('without the market, a dynasty league still gets trades of players graded, and no draft grades', () => {
  const swap = { date: 'Sep 2, 9:00 am', sides: [{ team: 1, players: [['Vet a', 'QB']], picks: [] }, { team: 2, players: [['Vet b', 'QB']], picks: [] }] };
  const h = buildHistory(raw), T = tradeStats(h, lineups, { 2026: [...trades[2026], swap] }, { type: 'dynasty', values: null });
  assert.equal(T.pickValues, null);
  assert.deepEqual(T.trades.map((t) => t.graded), [false, false, false, true]);
  assert.deepEqual(playerStats(h, lineups, 10, {}, { type: 'dynasty', values: null }).drafts, { bySeason: {}, drafters: [], steals: [], busts: [] });
});

const pickIn = (seasons, year, label, team = 4, extra = {}) => tradeStats(buildHistory(seasons), lineups, { [year]: [{ date: 'Sep 15, 9:00 am', sides: [{ team: team === 1 ? 2 : 1, players: [], picks: [label] }, { team, players: [['Vet z', 'WR']], picks: [] }] }] }, { type: 'dynasty', values, ...extra }).trades[0].sides[0].picks[0];

test('a pick from a manager who left counts by where his old team stands now', () => {
  assert.equal(pickIn(raw, 2025, '2027 Round 1').third, pickIn(raw, 2026, '2027 Round 1').third); // Dan's in 2025, Eve's in 2026
  assert.ok(pickIn(raw, 2025, '2027 Round 1').third);
});

test('players a Yahoo dynasty lists as kept are not part of the rookie draft', () => {
  const h = structuredClone(raw), s = h[1];
  s.weeks = games(4); delete s.finalThrough;
  s.draft = [...names.map((player, i) => ({ round: Math.floor(i / N) + 1, pick: (i % N) + 1, player, team: (i % N) + 1, keeper: true })), ...s.draft.map(({ from, ...d }) => ({ ...d, round: d.round + 11 }))];
  const D = playerStats(buildHistory(h), lineups, 10, {}, { type: 'dynasty', values }).drafts.bySeason[2026];
  assert.equal(D.kind, 'rookie');
  assert.equal(D.keepers.length, 44);
  assert.ok([...D.steals, ...D.busts].every((p) => p.player.startsWith('Rook')));
});

test("a rookie draft beside the startup has its own spots and prices", () => {
  const h = structuredClone(raw);
  h[0].rookieDraft = rookies.map((_, i) => ({ round: Math.floor(i / N) + 1, pick: (i % N) + 1, player: `New ${i}`, team: 1, from: N - (i % N) }));
  const rookie = pickIn(h, 2025, '2025 Rookie Round 2'), startup = pickIn(h, 2025, '2025 Round 2');
  assert.deepEqual([rookie.spot, rookie.became], ['2.01', 'New 4']);
  assert.deepEqual([startup.spot, startup.became], ['2.01', 'Vet e']);
  assert.ok(startup.value > rookie.value);
});

test('the pick table is for the next draft', () => {
  const year = (seasons) => tradeStats(buildHistory(seasons), lineups, trades, { type: 'dynasty', values }).pickValues.year;
  assert.equal(year(raw), 2027);
  assert.equal(year(raw.map((s) => ({ ...s, draft: [] }))), 2027); // drafted somewhere else, and already playing
  assert.equal(year([...raw, { ...raw[1], year: 2027, draft: [], weeks: games(0) }]), 2027); // set up, not drafted yet
});
