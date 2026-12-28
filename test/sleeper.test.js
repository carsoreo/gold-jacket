import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSeason, toLineups, toTrades, toMoves, lastWeek } from '../src/sleeper.js';
import { weekOf } from '../src/trades.js';
import { buildHistory } from '../src/history.js';
import { playerStats } from '../src/players.js';

const players = {
  10: { full_name: 'Bijan Robinson', position: 'RB' },
  20: { full_name: 'Puka Nacua', position: 'WR' },
  30: { full_name: 'Josh Allen', position: 'QB' },
  NE: { first_name: 'New England', last_name: 'Patriots', position: 'DEF' },
};
const league = { league_id: 'L1', season: '2027', settings: { playoff_week_start: 2, playoff_teams: 2 }, roster_positions: ['QB', 'RB', 'FLEX', 'DEF', 'BN'] };
const users = [{ user_id: 'u1', display_name: 'annx', metadata: { team_name: 'Ducks' } }, { user_id: 'u2', display_name: 'henry' }];
const rosters = [
  { roster_id: 1, owner_id: 'u1', settings: { wins: 1, losses: 0, fpts: 120, fpts_decimal: 50, fpts_against: 90 } },
  { roster_id: 2, owner_id: 'u2', settings: { wins: 0, losses: 1, fpts: 90, fpts_against: 120, fpts_against_decimal: 50 } },
];
const matchups = {
  1: [
    { roster_id: 1, matchup_id: 1, points: 120.5, starters: ['30', '10', '20', 'NE'], players: ['30', '10', '20', 'NE'], players_points: { 30: 30, 10: 40, 20: 45.5, NE: 5 } },
    { roster_id: 2, matchup_id: 1, points: 90, starters: ['0'], players: [], players_points: {} },
  ],
  2: [
    { roster_id: 1, matchup_id: 1, points: 80, custom_points: 85 },
    { roster_id: 2, matchup_id: 1, points: 100 },
  ],
};
const bracket = [{ r: 1, m: 1, p: 1, t1: 1, t2: 2, w: 2, l: 1 }];
const picks = [
  { round: 1, pick_no: 1, roster_id: 2, player_id: '10', is_keeper: true },
  { round: 1, pick_no: 2, roster_id: 1, player_id: '20', is_keeper: false },
];

test('a Sleeper season converts to the history format', () => {
  const s = toSeason({ league, users, rosters, matchups, bracket, picks, complete: true }, players);
  assert.equal(s.year, 2027);
  assert.equal(s.platform, 'sleeper');
  assert.equal(lastWeek(league), 2);
  assert.deepEqual(s.teams.map((t) => [t.id, t.name, t.manager, t.rank, t.pf, t.pa]), [[1, 'Ducks', 'annx', 2, 120.5, 90], [2, 'henry', 'henry', 1, 90, 120.5]]);
  assert.deepEqual(s.weeks[1].games[0], [{ team: 1, points: 85 }, { team: 2, points: 100 }]); // a commissioner's score override wins
  assert.deepEqual(s.draft, [{ round: 1, pick: 1, player: 'Bijan Robinson', team: 2, keeper: true }, { round: 1, pick: 2, player: 'Puka Nacua', team: 1, keeper: false }]);
  const h = buildHistory([s]);
  assert.equal(h.seasons[0].champion.manager, 'henry');
});

test('Sleeper lineups use the league roster slots; defenses go by nickname', () => {
  const [row] = toLineups({ league, matchups }, players);
  assert.deepEqual(row, { w: 1, t: 1, p: [['30', 'Josh Allen', 'QB', 30], ['10', 'Bijan Robinson', 'RB', 40], ['20', 'Puka Nacua', 'FLEX', 45.5], ['NE', 'Patriots', 'DEF', 5]] });
});

test("a move in the winter before a season counts from its first week, not from the season's last weeks", () => {
  const at = (...utc) => toMoves({ league: { season: '2027', settings: { type: 2 } }, transactions: { 1: [{ type: 'free_agent', status: 'complete', status_updated: Date.UTC(...utc), roster_ids: [1], adds: { 10: 1 } }] } }, players)[0].date;
  const dates = [at(2026, 11, 28, 17), at(2027, 0, 20, 17), at(2027, 7, 20, 16), at(2027, 11, 28, 17), at(2028, 0, 1, 3), at(2028, 0, 3, 17)];
  assert.deepEqual(dates.map((d) => d.split(',')[0]), ['Dec 28 2026', 'Jan 20 2027', 'Aug 20', 'Dec 28', 'Dec 31', 'Jan 3']);
  assert.deepEqual(dates.map((d) => weekOf(2027, d)), [1, 1, 1, 17, 17, 17]);
});

test('Sleeper trades list players and picks for each side', () => {
  const transactions = { 1: [{ type: 'trade', status: 'complete', status_updated: Date.UTC(2027, 9, 1, 16), roster_ids: [1, 2], adds: { 10: 1, 30: 2 }, draft_picks: [{ season: '2028', round: 2, roster_id: 2, previous_owner_id: 2, owner_id: 1 }, { season: '2028', round: 3, roster_id: 1, previous_owner_id: 2, owner_id: 1 }] }, { type: 'waiver', status: 'complete' }] };
  const [t] = toTrades({ rosters, users, transactions }, players);
  assert.deepEqual(t.sides, [
    { team: 1, players: [['Bijan Robinson', 'RB']], picks: ['2028 Round 2', '2028 Round 3 (from Ducks)'] }, // henry's own, and his own back
    { team: 2, players: [['Josh Allen', 'QB']], picks: [] },
  ]);
  assert.match(t.date, /^Oct 1, /);
  const spring = (y) => toTrades({ league: { season: '2027' }, rosters, users, transactions: { 1: [{ ...transactions[1][0], status_updated: Date.UTC(y, 2, 3, 16) }] } }, players)[0].date;
  assert.match(spring(2027), /^Mar 3, /); // before the season
  assert.match(spring(2028), /^Mar 3 2028, /); // after it
  const august = toTrades({ league: { season: '2027' }, rosters, users, transactions: { 1: [{ ...transactions[1][0], status_updated: Date.UTC(2028, 7, 5, 16) }] } }, players)[0].date;
  assert.match(august, /^Aug 5 2028, /); // the old league, a year on
});

test('the season ends later when playoff rounds take two weeks', () => {
  const weeks = (settings) => lastWeek({ settings });
  assert.equal(weeks({ playoff_week_start: 15, playoff_teams: 6 }), 17);
  assert.equal(weeks({ playoff_week_start: 15, playoff_teams: 4, playoff_round_type: 1 }), 17); // a two-week final
  assert.equal(weeks({ playoff_week_start: 14, playoff_teams: 4, playoff_round_type: 2 }), 17); // every round
  assert.equal(weeks({ playoff_week_start: 15, playoff_teams: 6, playoff_round_type: 2 }), 18); // the NFL season is over
});

test('a Sleeper season says what kind of league it is and whose each pick was', () => {
  const s = toSeason({ league: { ...league, name: ' Dynasty Dads ', settings: { ...league.settings, type: 2, best_ball: 1, league_average_match: 1 } }, users, rosters, matchups, bracket, complete: true,
    picks: picks.map((p, i) => ({ ...p, draft_slot: i + 1 })), draft: { settings: { teams: 2 }, slot_to_roster_id: { 1: 1, 2: 2 } } }, players);
  assert.deepEqual([s.type, s.leagueName, s.bestBall, s.median], ['dynasty', 'Dynasty Dads', true, true]);
  assert.deepEqual(s.draft.map((d) => [d.team, d.from]), [[2, 1], [1, 2]]);
});

test('Sleeper adds and drops, oldest first, without failed claims', () => {
  const at = (day) => Date.UTC(2027, 8, day, 16);
  const moves = toMoves({ league, transactions: { 1: [
    { type: 'free_agent', status: 'complete', status_updated: at(20), roster_ids: [2], adds: { 30: 2 }, drops: null },
    { type: 'waiver', status: 'failed', status_updated: at(16), roster_ids: [1], adds: { 30: 1 } },
    { type: 'waiver', status: 'complete', status_updated: at(16), roster_ids: [1], adds: { 10: 1 }, drops: { 20: 1 } },
    { type: 'trade', status: 'complete', status_updated: at(17), roster_ids: [1, 2], adds: { 10: 2 } },
  ] } }, players);
  assert.deepEqual(moves, [
    { date: 'Sep 16, 12:00 pm', team: 1, adds: [['Bijan Robinson', 'RB', 'waivers']], drops: [['Puka Nacua', 'WR']] },
    { date: 'Sep 20, 12:00 pm', team: 2, adds: [['Josh Allen', 'QB', 'freeagents']], drops: [] },
  ]);
});

test("moves from before the draft don't count, except before a dynasty's rookie draft", () => {
  const transactions = { 1: [{ type: 'free_agent', status: 'complete', status_updated: 100, roster_ids: [1], adds: null, drops: { 10: 1 } }] };
  const count = (type, rounds) => toMoves({ league: { ...league, settings: { type } }, transactions, draft: { last_picked: 200, settings: { rounds } } }, players).length;
  assert.deepEqual([count(0, 15), count(1, 15), count(2, 25), count(2, 4)], [0, 0, 0, 1]);
});

test('an auction goes by price', () => {
  const s = toSeason({ league, users, rosters, matchups, bracket, complete: true, draft: { type: 'auction', settings: { teams: 2 }, slot_to_roster_id: { 1: 1, 2: 2 } },
    picks: picks.map((p, i) => ({ ...p, draft_slot: i + 1, metadata: { amount: String([3, 41][i]) } })) }, players);
  assert.deepEqual(s.draft.map((d) => [d.round, d.pick, d.player, d.cost, d.from]), [[1, 1, 'Puka Nacua', 41, undefined], [1, 2, 'Bijan Robinson', 3, undefined]]);
  assert.equal(s.auction, true);
});

test("after a startup, that year's picks are for its separate rookie draft", () => {
  const at = (ms) => ({ type: 'trade', status: 'complete', status_updated: ms, roster_ids: [1, 2], adds: { 10: 2 }, draft_picks: [{ season: '2027', round: 2, roster_id: 2, previous_owner_id: 2, owner_id: 1 }] });
  const labels = toTrades({ league, rosters, users, transactions: { 1: [at(300), at(100)] }, split: 200 }, players).map((t) => t.sides[0].picks[0]);
  assert.deepEqual(labels, ['2027 Rookie Round 2', '2027 Round 2']);
});

test('waiver budget in a trade is listed for the side that got it', () => {
  const transactions = { 1: [{ type: 'trade', status: 'complete', status_updated: Date.UTC(2027, 9, 1, 16), roster_ids: [1, 2], adds: { 10: 1 }, draft_picks: [], waiver_budget: [{ sender: 1, receiver: 2, amount: 20 }] }] };
  assert.deepEqual(toTrades({ rosters, users, transactions }, players)[0].sides.map((s) => s.picks), [[], ['$20 of waiver budget']]);
});

test('a migrated league: Sleeper marks keepers itself and team numbers do not carry over from Yahoo', () => {
  const yahoo = { year: 2026, platform: 'yahoo', playoffStart: 2, teams: [{ id: 2, name: 'Y', manager: 'Ann', rank: 1, wins: 1, losses: 0, ties: 0, pf: 1, pa: 0 }, { id: 1, name: 'Z', manager: 'Hank', rank: 2, wins: 0, losses: 1, ties: 0, pf: 0, pa: 1 }],
    weeks: [1, 2].map((week) => ({ week, games: [[{ team: 1, points: 1 }, { team: 2, points: 2 }]] })), draft: [] };
  const sleeper = toSeason({ league, users, rosters, matchups, bracket, picks, complete: true }, players);
  // Yahoo team 2 (Ann) ended 2026 with Puka; Sleeper roster 2 is someone else, so Puka isn't a keeper for them.
  const lineups = { 2026: [{ w: 2, t: 2, p: [[1, 'Puka Nacua', 'WR', 10]] }], 2027: toLineups({ league, matchups }, players) };
  const h = buildHistory([yahoo, sleeper], { annx: 'Ann', henry: 'Hank' });
  assert.deepEqual(h.managers.map((m) => m.manager).toSorted(), ['Ann', 'Hank']); // one person across both platforms
  const d = playerStats(h, lineups).drafts.bySeason[2027];
  assert.deepEqual(d.keepers, [1]); // only Sleeper's own keeper mark
});
