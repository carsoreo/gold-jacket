import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatten, yahooClient, collectSeason, merge, check, problems, tradeDate } from '../src/yahoo-api.js';

// Raw responses in Yahoo's own wrapping, for a 2-team league two weeks long with week 1 final.
const T = (n) => `461.l.7.t.${n}`;
const meta = { league_key: '461.l.7', name: 'L' };
const list = (items) => Object.assign(Object.fromEntries(items.map((x, i) => [i, x])), { count: items.length });
const team = (n, name, nick, rank, w, l, pf, pa) => ({ team: [[{ team_key: T(n) }, { team_id: String(n) }, { name }, [], { managers: [{ manager: { nickname: nick, email: 'private@example.com' } }] }],
  { team_points: { total: String(pf) } }, { team_standings: { rank: String(rank), outcome_totals: { wins: String(w), losses: String(l), ties: 0 }, points_for: String(pf), points_against: String(pa) } }] });
const player = (key, name, pos, slot, pts, extra = []) => ({ player: [[{ player_key: `461.p.${key}` }, { player_id: String(key) }, { name: { full: name } }, { editorial_team_full_name: 'Los Angeles Chargers' }, { display_position: pos }, ...extra],
  { selected_position: [{ coverage_type: 'week' }, { position: slot }] }, { player_points: { coverage_type: 'week', total: String(pts) } }] });
const at = Date.UTC(2026, 10, 22, 4, 2) / 1000; // Nov 21, 11:02 pm Eastern
const RAW = {
  'games;game_codes=nfl;seasons=2026': { games: list([{ game: [{ game_key: '461', code: 'nfl', season: '2026' }] }]) },
  'league/461.l.7': { league: [{ ...meta, start_week: '1', end_week: '2', current_week: '2', is_finished: 0 }] },
  'league/461.l.7/settings': { league: [meta, { settings: [{ playoff_start_week: '2', num_playoff_teams: '2', roster_positions: [{ roster_position: { position: 'QB', count: 1 } }, { roster_position: { position: 'DEF', count: 1 } }, { roster_position: { position: 'BN', count: 2 } }] }] }] },
  'league/461.l.7/standings': { league: [meta, { standings: [{ teams: list([team(1, 'Ann FC', 'ann', 1, 1, 0, 100.5, 90), team(2, 'Bobcats', 'bob', 2, 0, 1, 90, '100.49999999999997')]) }] }] },
  'league/461.l.7/scoreboard;week=1': { league: [meta, { scoreboard: { 0: { matchups: list([{ matchup: { week: '1', 0: { teams: list([
    { team: [[{ team_key: T(1) }], { team_points: { total: '100.5' } }] }, { team: [[{ team_key: T(2) }], { team_points: { total: '90' } }] }]) } } }]) }, week: '1' } }] },
  [`team/${T(1)}/roster;week=1/players/stats;type=week;week=1`]: { team: [[{ team_key: T(1) }], { roster: { 0: { players: list([player(30977, 'Josh Allen', 'QB', 'QB', 95.5), player(100023, 'Los Angeles', 'DEF', 'DEF', 5), player(5, 'Bench Guy', 'WR', 'BN', 12)]) }, coverage_type: 'week' } }] },
  [`team/${T(2)}/roster;week=1/players/stats;type=week;week=1`]: { team: [[{ team_key: T(2) }], { roster: { 0: { players: list([player(7, 'Short', 'QB', 'QB', 80)]) } } }] },
  'league/461.l.7/draftresults': { league: [meta, { draft_results: list([{ draft_result: { pick: 1, round: 1, team_key: T(1), player_key: '461.p.30977' } }, { draft_result: { pick: 2, round: 1, team_key: T(2), player_key: '461.p.7' } },
    { draft_result: { pick: 3, round: 2, team_key: T(2), player_key: '461.p.5' } }]) }] },
  'league/461.l.7/players;player_keys=461.p.30977,461.p.7,461.p.5': { league: [meta, { players: list([{ player: [[{ player_key: '461.p.30977' }, { name: { full: 'Josh Allen' } }]] }, { player: [[{ player_key: '461.p.7' }, { name: { full: 'Short' } }]] }, { player: [[{ player_key: '461.p.5' }, { name: { full: 'Bench Guy' } }]] }]) }] },
  'league/461.l.7/transactions;types=trade': { league: [meta, { transactions: list([
    { transaction: [{ type: 'trade', status: 'successful', timestamp: String(at), trader_team_key: T(1), tradee_team_key: T(2), picks: [
      { pick: { source_team_key: T(2), destination_team_key: T(1), original_team_key: T(3), original_team_name: 'Third Team', round: '3' } },
      { pick: { source_team_key: T(1), destination_team_key: T(2), original_team_key: T(1), round: '6' } }] },
    { players: list([{ player: [[{ player_key: '461.p.9' }, { name: { full: 'Gabe Davis' } }, { display_position: 'WR' }], { transaction_data: [{ type: 'trade', source_team_key: T(2), destination_team_key: T(1) }] }] },
      { player: [[{ player_key: '461.p.8' }, { name: { full: 'Joshua Dobbs' } }, { display_position: 'QB' }], { transaction_data: [{ type: 'trade', source_team_key: T(1), destination_team_key: T(2) }] }] }]) }] },
    { transaction: [{ type: 'trade', status: 'proposed', timestamp: String(at), trader_team_key: T(1), tradee_team_key: T(2) }] }]) }] },
  'league/461.l.7/transactions;types=add,drop': { league: [meta, { transactions: list([
    { transaction: [{ type: 'drop', status: 'successful', timestamp: String(at + 60) }, { players: list([
      { player: [[{ name: { full: 'Short' } }, { display_position: 'QB' }], { transaction_data: { type: 'drop', source_type: 'team', source_team_key: T(2), destination_type: 'waivers' } }] }]) }] },
    { transaction: [{ type: 'add/drop', status: 'successful', timestamp: String(at) }, { players: list([
      { player: [[{ name: { full: 'Chargers' } }, { display_position: 'DEF' }], { transaction_data: [{ type: 'add', source_type: 'waivers', destination_type: 'team', destination_team_key: T(1) }] }] },
      { player: [[{ name: { full: 'Bench Guy' } }, { display_position: 'WR' }], { transaction_data: [{ type: 'drop', source_type: 'team', source_team_key: T(1), destination_type: 'waivers' }] }] }]) }] }]) }] },
};

function stub({ fail = {} } = {}) {
  const calls = [];
  const fetch = async (url, opts) => {
    if (url.includes('get_token')) { calls.push(['token', opts.body.get('grant_type')]); return { ok: true, json: async () => ({ access_token: 'A', expires_in: 3600 }) }; }
    const path = decodeURIComponent(url.split('/fantasy/v2/')[1].replace(/\?format=json$/, ''));
    calls.push([path, opts.headers.Authorization]);
    if (fail[path]) { fail[path]--; return { ok: false, status: 999 }; }
    if (!RAW[path]) return { ok: false, status: 400 };
    return { ok: true, json: async () => ({ fantasy_content: RAW[path] }) };
  };
  return { calls, fetch };
}
const env = { YAHOO_CLIENT_ID: 'id', YAHOO_CLIENT_SECRET: 's', YAHOO_REFRESH_TOKEN: 'r' };

test("flatten turns Yahoo's wrappers into plain data, keeping repeated wrappers as a list", () => {
  assert.deepEqual(flatten([]), []);
  assert.deepEqual(flatten({ count: 0 }), []);
  assert.deepEqual(flatten({ roster_position: { position: 'QB', count: 1 } }), { roster_position: { position: 'QB', count: 1 } });
  assert.deepEqual(flatten([{ a: 1 }, { b: '2' }, []]), { a: 1, b: '2' });
  assert.deepEqual(flatten({ 0: { x: 1 }, 1: { y: 2 }, count: 2 }), [{ x: 1 }, { y: 2 }]);
  assert.deepEqual(flatten({ league: [{ name: 'L' }, { 0: { week: '3' } }] }), { league: { name: 'L', week: '3' } });
  assert.deepEqual(flatten([{ pick: { round: 1 } }, { pick: { round: 2 } }]), [{ pick: { round: 1 } }, { pick: { round: 2 } }]);
  assert.deepEqual(flatten([{ pick: { round: 1 } }]), { pick: { round: 1 } }); // a single one stays an object
  assert.equal(flatten(null), null);
});

test('the client signs in once, waits between requests, and retries when Yahoo throttles', async () => {
  const { calls, fetch } = stub({ fail: { 'league/461.l.7': 2 } });
  const waits = [];
  const get = yahooClient(env, { fetch, wait: async (ms) => { waits.push(ms); } });
  assert.equal((await get('league/461.l.7')).league.current_week, '2');
  assert.deepEqual(calls.map((c) => c[0]), ['token', 'league/461.l.7', 'league/461.l.7', 'league/461.l.7']);
  assert.equal(calls[1][1], 'Bearer A');
  assert.deepEqual(waits, [1000, 30000, 1000, 60000, 1000]);
  await assert.rejects(get('nope'), /HTTP 400 for nope/);
  assert.throws(() => yahooClient({}), /Missing YAHOO_CLIENT_ID, YAHOO_CLIENT_SECRET, YAHOO_REFRESH_TOKEN/);
});

test('a season collects into the same shapes the browser scripts save, final weeks only', async () => {
  const { fetch } = stub();
  const get = yahooClient(env, { fetch, wait: async () => {} });
  const old = { year: 2026, leagueId: 190200, playoffsText: 'Playoffs: 2 teams', teams: [{ id: 2, manager: 'Robert' }], draft: [{ round: 2, pick: 1, keeper: true }] };
  const { season, lineups, trades, moves } = await collectSeason(get, 2026, 7, old);
  assert.deepEqual(season.teams, [
    { id: 1, name: 'Ann FC', manager: 'ann', rank: 1, wins: 1, losses: 0, ties: 0, pf: 100.5, pa: 90 },
    { id: 2, name: 'Bobcats', manager: 'Robert', rank: 2, wins: 0, losses: 1, ties: 0, pf: 90, pa: 100.5 }]); // a manager already saved keeps his name
  assert.equal(JSON.stringify(season).includes('example.com'), false); // never an email
  assert.deepEqual([season.finalThrough, season.playoffStart, season.playoffTeams, season.rosterPositions, season.playoffsText], [1, 2, 2, 'QB, DEF, BN, BN', 'Playoffs: 2 teams']);
  assert.deepEqual(season.weeks, [{ week: 1, games: [[{ team: 1, points: 100.5 }, { team: 2, points: 90 }]] }, { week: 2, games: [] }]);
  assert.deepEqual(season.draft, [
    { round: 1, pick: 1, player: 'Josh Allen', team: 1, keeper: false }, { round: 1, pick: 2, player: 'Short', team: 2, keeper: false },
    { round: 2, pick: 1, player: 'Bench Guy', team: 2, keeper: true }]); // pick within the round; keeper flag from the saved season
  assert.deepEqual(lineups, [
    { w: 1, t: 1, p: [[30977, 'Josh Allen', 'QB', 95.5], [null, 'Chargers', 'DEF', 5], [5, 'Bench Guy', 'BN', 12]] },
    { w: 1, t: 2, p: [[7, 'Short', 'QB', 80]] }]);
  assert.deepEqual(trades, [{ sides: [
    { team: 2, players: [['Joshua Dobbs', 'QB']], picks: ['Round 6'] },
    { team: 1, players: [['Gabe Davis', 'WR']], picks: ['Round 3 (from Third Team)'] }], date: 'Nov 21, 11:02 pm' }]);

  assert.deepEqual(moves, [ // oldest first
    { date: 'Nov 21, 11:02 pm', team: 1, adds: [['Chargers', 'DEF', 'waivers']], drops: [['Bench Guy', 'WR']] },
    { date: 'Nov 21, 11:03 pm', team: 2, adds: [], drops: [['Short', 'QB']] }]);

  // Merging replaces only this season; the check reports what changes and starters that don't add up.
  const files = { history: [{ year: 2025 }, { year: 2026, teams: [{ id: 1, name: 'Ann' }, { id: 2, name: 'Bobcats' }], weeks: [{ week: 1, games: [[{ team: 1, points: 100.5 }, { team: 2, points: 89 }]] }] }],
    lineups: { 2025: ['keep'], 2026: [{ w: 1, t: 1, p: [[30977, 'Josh Allen', 'QB', 95.5], [null, 'Chargers', 'DEF', 5], [5, 'Bench Guy', 'BN', 12]] }] }, trades: { 2025: ['keep'], 2026: [] } };
  const got = { season, lineups, trades, moves };
  const merged = merge(files, got);
  assert.deepEqual(merged.history.map((s) => s.year), [2025, 2026]);
  assert.equal(merged.history[1], season);
  assert.deepEqual([merged.lineups[2025], merged.trades[2025], merged.lineups[2026]], [['keep'], ['keep'], lineups]);
  assert.deepEqual(merged.moves, { 2026: moves });
  assert.deepEqual(check(files, got), [
    'Team names: 1', '  1: Ann -> Ann FC',
    'Scores: 1', '  week 1, team 2: 89 -> 90',
    'Lineups: 1', '  week 1, team 2 (new)',
    'Trades: 1', '  new or changed: Nov 21, 11:02 pm',
    'Adds and drops: 2 (saved: 0)',
    'Starters not adding up to the team score: 1', '  week 1, team 2: starters 80.00, score 90']);
});

test('a season that looks wrong is reported, so an unattended run does not save it', () => {
  const team = (id) => ({ id, rank: id, wins: 1, losses: 0, ties: 0, pf: 10, pa: 9 }), starter = (points) => [[1, 'A', 'QB', points], [2, 'B', 'BN', 50], [3, 'C', 'IR', 9]];
  const good = { season: { year: 2026, finalThrough: 1, teams: [team(1), team(2)], draft: [{}, {}], weeks: [{ week: 1, games: [[{ team: 1, points: 10 }, { team: 2, points: 9 }]] }, { week: 2, games: [] }] },
    lineups: [{ w: 1, t: 1, p: starter(10) }, { w: 1, t: 2, p: starter(9) }], trades: [{}], moves: [{}, {}] };
  const files = { history: [structuredClone(good.season)], lineups: { 2026: good.lineups }, trades: { 2026: good.trades }, moves: { 2026: good.moves } };
  const bad = (change) => { const got = structuredClone(good); change(got); return problems(files, got); };
  assert.deepEqual(problems(files, good), []); // bench points don't count, and a week still to come may be empty
  assert.deepEqual(problems({ history: [] }, good), []); // a first run has nothing to compare with
  assert.deepEqual(bad((g) => g.season.teams.pop()), ['1 teams, 2 saved']);
  assert.deepEqual(bad((g) => { g.season.teams = []; }), ['no teams', '0 teams, 2 saved']);
  assert.deepEqual(bad((g) => { g.season.finalThrough = 0; }), ['final through week 0, week 1 saved']);
  assert.deepEqual(bad((g) => { g.season.finalThrough = NaN; }), ['no final week']);
  assert.deepEqual(bad((g) => { g.season.finalThrough = 2; }), ['week 2 is final but has no games']);
  assert.deepEqual(bad((g) => { g.season.draft = []; }), ['0 draft picks, 2 saved']);
  assert.deepEqual(bad((g) => { g.lineups[0].p = []; }), ['week 1: 1 empty lineup', 'week 1, team 1: starters 0.00, score 10']);
  assert.deepEqual(bad((g) => { g.lineups[1].p = starter(8); }), ['week 1, team 2: starters 8.00, score 9']);
  assert.deepEqual(bad((g) => { g.trades = []; g.moves = []; }), ['0 trades, 1 saved', '0 adds and drops, 2 saved']);
  assert.deepEqual(bad((g) => { g.season.teams[1].rank = null; }), ['standings incomplete for team 2']);
  assert.deepEqual(bad((g) => { g.season.teams[0].wins = NaN; }), ['standings incomplete for team 1']);
  assert.deepEqual(bad((g) => { g.season.weeks[0].games[0].forEach((t) => { t.points = 0; }); g.lineups = []; }), ['week 1 is final but has no scores']);
  assert.deepEqual(bad((g) => { g.season.weeks[0].games[0][0].points = NaN; }), ['week 1 is final but has no scores']);

  assert.deepEqual(bad((g) => { g.season.weeks[0].games.push([{ team: 3, points: 0 }, { team: 4, points: 0 }]); }), []); // two abandoned teams

  const more = structuredClone(files);
  more.history[0].weeks[0].games.push([{ team: 3, points: 1 }, { team: 4, points: 2 }]);
  assert.deepEqual(problems(more, good), ['week 1: 1 games, 2 saved']);

  // A score changed by the commissioner and already saved is let through; a different one is not.
  const edited = structuredClone(good);
  edited.season.weeks[0].games[0][0].points = 12;
  const saved = { ...files, history: [edited.season] };
  assert.deepEqual(problems(saved, edited), []);
  edited.season = structuredClone(edited.season);
  edited.season.weeks[0].games[0][0].points = 13;
  assert.deepEqual(problems(saved, edited), ['week 1, team 1: starters 10.00, score 13']);
});

test('trade dates read like Yahoo shows them', () => {
  assert.equal(tradeDate(Date.UTC(2026, 8, 6, 4, 7) / 1000), 'Sep 6, 12:07 am');
  assert.equal(tradeDate(Date.UTC(2026, 9, 20, 13, 15) / 1000), 'Oct 20, 9:15 am');
});
