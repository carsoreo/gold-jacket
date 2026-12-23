import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory } from '../src/history.js';
import { tradeStats, addExtraPicks, weekOf } from '../src/trades.js';

const team = (id, manager, rank) => ({ id, name: `${manager} FC`, manager, rank, wins: 1, losses: 1, ties: 0, pf: 200, pa: 200 });
const season = {
  year: 2024, playoffStart: 4, draft: [],
  teams: [team(1, 'Ann', 1), team(2, 'Bob', 2)],
  weeks: [1, 2, 3, 4].map((week) => ({ week, games: [[{ team: 1, points: 100 }, { team: 2, points: 90 }]] })),
};
// Ann trades Runner to Bob before week 3 and gets Catcher back.
const lineups = { 2024: [1, 2, 3, 4].flatMap((w) => [
  { w, t: 1, p: [[1, w < 3 ? 'Runner' : 'Catcher', 'RB', w < 3 ? 20 : 5]] },
  { w, t: 2, p: [[2, w < 3 ? 'Catcher' : 'Runner', w < 3 ? 'WR' : 'RB', w < 3 ? 5 : 20]] },
]) };
const trades = { 2024: [{ date: 'Sep 17, 9:00 am', sides: [{ team: 1, players: [['Catcher', 'WR']], picks: ['Round 3'] }, { team: 2, players: [['Runner', 'RB']], picks: [] }] }] };

test('without enough drafts, trades are judged on the players alone, and picks are listed', () => {
  const t = tradeStats(buildHistory([season]), lineups, trades);
  const [x] = t.trades;
  assert.equal(x.week, 3);
  assert.deepEqual(x.sides.map((s) => s.value), [10, 40]); // 2 weeks each after the trade
  assert.equal(x.winner, 1);
  assert.equal(x.margin, 30);
  assert.deepEqual(x.sides[0].picks.map((p) => [p.label, p.value]), [['Round 3', null]]);
  assert.equal(t.pickValues, null);
  assert.deepEqual(t.managers.map((m) => [m.manager, m.wins, m.losses, m.net]), [['Bob', 1, 0, 30], ['Ann', 0, 1, -30]]);
  assert.equal(t.partners[0].pair, 'Ann & Bob');
});

test('a trade date maps to its NFL week (week 1 starts the Tuesday after Labor Day)', () => {
  assert.equal(weekOf(2024, 'Sep 5, 8:00 pm'), 1); // 2024 kickoff night
  assert.equal(weekOf(2024, 'Aug 20, 1:00 pm'), 1); // preseason
  assert.equal(weekOf(2024, 'Nov 16, 12:46 pm'), 11);
  assert.equal(weekOf(2025, 'Nov 5, 12:38 pm'), 10);
  assert.equal(weekOf(2024, 'Jan 2, 9:00 am'), 18); // January belongs to the season that started in September
});

test('a player traded back is credited from the second trade, not his first stint', () => {
  const lu = { 2024: [1, 2, 3, 4].flatMap((w) => [
    { w, t: 1, p: [[1, 'Boomerang', 'RB', w === 2 ? 0 : 10]] }, // on Ann weeks 1, 3, 4; with Bob in week 2
    { w, t: 2, p: [[2, 'Other', 'WR', 5]] },
  ]) };
  const back = { 2024: [{ date: 'Sep 24, 9:00 am', sides: [{ team: 1, players: [['Boomerang', 'RB']], picks: [] }, { team: 2, players: [['Other', 'WR']], picks: [] }] }] };
  assert.equal(tradeStats(buildHistory([season]), lu, back).trades[0].week, 4);
});

test('no trade history means no trade stats', () => {
  assert.equal(tradeStats(buildHistory([season]), lineups, {}), null);
});

test('each side of a scored trade gets a grade, and so does each manager', () => {
  const t = tradeStats(buildHistory([season]), lineups, trades);
  assert.deepEqual(t.trades[0].sides.map((s) => s.grade), ['F', 'A']); // the only trade: one full gap behind and ahead
  assert.deepEqual(t.managers.map((m) => [m.manager, m.grade]), [['Bob', 'A'], ['Ann', 'F']]);
});

test('points from a week the receiving team had no game are not counted', () => {
  const four = { ...season, teams: [...season.teams, team(3, 'Cy', 3), team(4, 'Di', 4)],
    weeks: [1, 2, 3, 4].map((week) => ({ week, games: [[{ team: 1, points: 100 }, { team: 2, points: 90 }], ...(week < 4 ? [[{ team: 3, points: 80 }, { team: 4, points: 70 }]] : [])] })) };
  const lu = { 2024: [3, 4].flatMap((w) => [{ w, t: 3, p: [[1, 'Runner', 'RB', 10]] }, { w, t: 4, p: [[2, 'Catcher', 'WR', 5]] }]) };
  const swap = { 2024: [{ date: 'Sep 17, 9:00 am', sides: [{ team: 3, players: [['Runner', 'RB']], picks: [] }, { team: 4, players: [['Catcher', 'WR']], picks: [] }] }] };
  assert.deepEqual(tradeStats(buildHistory([four]), lu, swap).trades[0].sides.map((s) => s.value), [10, 5]); // week 3 only
});

// A four-team keeper league: nine rounds of picks and two of keepers, a star and a filler each, straight order, last place first. Early picks score more.
const four = ['Ann', 'Bob', 'Cy', 'Di'];
const league = (years, { rounds = 9 } = {}) => {
  const seasons = [], lineups = {};
  for (const year of years) {
    const draft = [];
    for (let r = 1; r <= rounds; r++) four.forEach((_, i) => draft.push({ round: r, pick: i + 1, team: i + 1, player: `P${year}-${r}-${i + 1}`, keeper: false }));
    ['Star', 'Filler'].forEach((k, j) => four.forEach((_, i) => draft.push({ round: rounds + 1 + j, pick: i + 1, team: i + 1, player: `${k} ${i + 1}`, keeper: year > years[0] })));
    seasons.push({ year, playoffStart: 3, draft, teams: four.map((m, i) => team(i + 1, m, 4 - i)),
      weeks: [1, 2, 3, 4].map((week) => ({ week, games: [[{ team: 1, points: 100 }, { team: 2, points: 90 }], [{ team: 3, points: 80 }, { team: 4, points: 70 }]] })) });
    lineups[year] = [1, 2, 3, 4].flatMap((w) => four.map((_, i) => ({ w, t: i + 1, p: [
      [1, `Star ${i + 1}`, 'RB', 30], [99, `Filler ${i + 1}`, 'RB', 12],
      ...Array.from({ length: rounds }, (_, r) => [r + 2, `P${year}-${r + 1}-${i + 1}`, r < 4 ? 'RB' : 'BN', Math.max(5, 25 - (r * 4 + i))]),
    ] })));
  }
  return { seasons, lineups };
};
const deal = (date, a, b) => ({ date, sides: [{ team: 1, players: [], picks: [], ...a }, { team: 2, players: [], picks: [], ...b }] });
const picksOf = (t, i = 0) => t.trades[0].sides[i].picks;

test('picks are worth what that spot has given, and a used one shows who it became', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const t = tradeStats(buildHistory(seasons), lu, { 2022: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']], picks: ['Round 1', 'Round 1 (from Di FC)', 'Round 5'] }, { players: [['Star 1', 'RB']] })] });
  const [mid, late, fifth] = picksOf(t);
  assert.deepEqual([mid.third, late.third], [null, null]); // the spot is known: Bob picked second of four, Di last
  assert.deepEqual([mid.became, late.became], ['P2023-1-2', 'P2023-1-4']);
  assert.ok(mid.value > late.value && late.value > fifth.value && fifth.value >= 0);
  assert.equal(t.trades[0].winner, 0); // even players, so the picks decide it
  assert.deepEqual([mid.spot, late.spot], ['1.02', '1.04']);
  const { year, kept, rounds } = t.pickValues; // the next draft
  assert.deepEqual([year, kept], [2024, 8]);
  assert.ok(rounds[0][0] > rounds[0][2]);
});

test('a pick for a draft still to come follows the standings, and one further out is a mid pick', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const t = tradeStats(buildHistory(seasons), lu, { 2023: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']], picks: ['Round 1 (from Ann FC)', 'Round 1 (from Di FC)', '2025 Round 1 (from Di FC)'] }, { players: [['Star 1', 'RB']] })] });
  assert.deepEqual(picksOf(t).map((p) => p.third), ['early', 'late', null]); // Ann finished last, Di first
  assert.deepEqual(picksOf(t).map((p) => p.year), [2024, 2024, 2025]);
  const [early, late, far] = picksOf(t).map((p) => p.value);
  assert.ok(early > far && far > late);
});

test('a player who is kept counts for the seasons after, and one who is not does not', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const t = tradeStats(buildHistory(seasons), lu, { 2021: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']] }, { players: [['P2021-1-1', 'RB']] })] });
  const [star, once] = t.trades[0].sides.map((x) => x.players[0]);
  assert.ok(once.now > 0); assert.equal(once.later, 0);
  assert.ok(star.later > star.now); // two finished seasons as a keeper, and an estimate after them
  assert.equal(star.value, Math.round((star.now + star.later) * 100) / 100);
});

test('trades of only picks are listed but not graded', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const t = tradeStats(buildHistory(seasons), lu, { 2022: [deal('Sep 20, 9:00 am', { picks: ['Round 1'] }, { picks: ['Round 9'] })] });
  assert.equal(t.trades[0].graded, false);
  assert.equal(t.trades[0].winner, null);
  assert.deepEqual(t.managers.map((m) => [m.trades, m.wins, m.net, m.grade]), [[1, 0, 0, null], [1, 0, 0, null]]);
});

test('extra picks join the one trade they belong to', () => {
  const h = buildHistory([season]);
  const list = () => ({ 2024: [{ date: 'Sep 17, 9:00 am', sides: [{ team: 1, players: [], picks: ['Round 3'] }, { team: 2, players: [], picks: [] }] }] });
  const good = list();
  assert.deepEqual(addExtraPicks(h, good, { 2024: [{ date: 'Sep 17', picks: { Ann: ['2026 Round 2'], Bob: ['2027 Round 1'] } }] }), []);
  assert.deepEqual(good[2024][0].sides.map((x) => x.picks), [['Round 3', '2026 Round 2'], ['2027 Round 1']]);
  const bad = list();
  assert.deepEqual(addExtraPicks(h, bad, { 2024: [{ date: 'Sep 1', picks: { Ann: [], Bob: ['2026 Round 1'] } }, { date: 'Sep 17', picks: { Ann: [], Zed: [] } }] }), ['2024 Sep 1', '2024 Sep 17']);
  assert.deepEqual(bad, list());
});

test('an undrafted season after the last one changes no pick values', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const list = { 2023: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']], picks: ['Round 1'] }, { players: [['Star 1', 'RB']] })] };
  const next = { year: 2024, playoffStart: 3, draft: [], teams: seasons[0].teams, weeks: [] };
  assert.deepEqual(tradeStats(buildHistory([...seasons, next]), lu, list).pickValues, tradeStats(buildHistory(seasons), lu, list).pickValues);
});

test('a season under way counts the weeks to come at the pace so far', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const list = { 2023: [deal('Sep 6, 9:00 am', { players: [['Star 2', 'RB']] }, { players: [['Filler 1', 'RB']] })] };
  const full = tradeStats(buildHistory(seasons), lu, list).trades[0].sides[0].players[0].now;
  const half = seasons.map((s) => (s.year === 2023 ? { ...s, playoffTeams: 4, weeks: s.weeks.slice(0, 2), finalThrough: 2 } : s));
  const now = tradeStats(buildHistory(half), lu, list).trades[0].sides[0].players[0].now;
  assert.ok(now > full * 0.7 && now < full * 1.05, `${now} of ${full}`);
});

test('in a snake league the next draft turns around in even rounds', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const snake = seasons.map((s) => ({ ...s, draft: s.draft.map((d) => (d.keeper || d.round % 2 ? d : { ...d, pick: 5 - d.pick })) }));
  const t = tradeStats(buildHistory(snake), lu, { 2023: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']], picks: ['Round 1 (from Ann FC)', 'Round 2 (from Ann FC)'] }, { players: [['Star 1', 'RB']] })] });
  assert.deepEqual(picksOf(t).map((p) => p.third), ['early', 'late']);
});

test('trades that can\'t be judged are not graded: nothing listed on a side, or no lineups that season', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const t = tradeStats(buildHistory(seasons), lu, { 2022: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']] }, {})] });
  assert.equal(t.trades[0].graded, false);
  const { 2022: _, ...missing } = lu;
  assert.equal(tradeStats(buildHistory(seasons), missing, { 2022: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']] }, { players: [['Star 1', 'RB']] })] }).trades[0].graded, false);
});

test('a spring trade is before the season, unless its date says it is the year after', () => {
  assert.equal(weekOf(2024, 'Apr 10, 9:00 am'), 1);
  assert.ok(weekOf(2024, 'Mar 3 2025, 9:00 am') > 18);
});

test('a coming draft with fewer keepers or an extra pick changes what its picks are worth', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const list = { 2023: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']], picks: ['Round 1 (from Ann FC)', '2026 Round 1'] }, { players: [['Star 1', 'RB']] })] };
  const at = (drafts) => picksOf(tradeStats(buildHistory(seasons), lu, list, { drafts })).map((p) => p.value);
  const usual = at({}), fewer = at({ 2024: { keepers: 1 } }), extra = at({ 2024: { extraPicks: [[1, 1]] } });
  assert.ok(fewer[0] > usual[0] && fewer[1] > usual[1]); // and the drafts after it
  assert.ok(extra[0] < usual[0]); assert.equal(extra[1], usual[1]); // that year only
});

test('once the next season is under way, a kept player goes by how he is doing in it', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023, 2024]);
  const live = seasons.map((s) => (s.year === 2024 ? { ...s, playoffStart: 9, playoffTeams: 4, weeks: Array.from({ length: 6 }, (_, i) => ({ ...s.weeks[0], week: i + 1 })), finalThrough: 6 } : s));
  const list = { 2023: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']] }, { players: [['Star 1', 'RB']] })] };
  const scoring = (pts) => ({ ...lu, 2024: Array.from({ length: 6 }, (_, i) => lu[2024].slice(0, 4).map((r) => ({ ...r, w: i + 1, p: r.p.map((x) => (x[1] === 'Star 2' ? [...x.slice(0, 3), pts] : x)) }))).flat() });
  const later = (pts) => tradeStats(buildHistory(live), scoring(pts), list).trades[0].sides[0].players[0].later;
  assert.ok(later(40) > later(20) && later(20) > later(1));
});

test('a season without lineups does not wipe out a kept player', () => {
  const { seasons, lineups: lu } = league([2020, 2021, 2022, 2023]);
  const { 2022: _, ...missing } = lu;
  const list = { 2021: [deal('Sep 20, 9:00 am', { players: [['Star 2', 'RB']] }, { players: [['P2021-1-1', 'RB']] })] };
  assert.ok(tradeStats(buildHistory(seasons), missing, list).trades[0].sides[0].players[0].later > 0);
});
