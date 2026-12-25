// Runs the real Sleeper collector against a pretend Sleeper: fetch answers from a table, with empty lists for what a
// league hasn't got, as the real one does. Anything else is a 404.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = new URL('../scripts/sleeper.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const league = (id, season, prev, over = {}) => ({ league_id: id, name: 'Dads', season, status: 'complete', previous_league_id: prev, settings: { type: 2, playoff_week_start: 2, playoff_teams: 2 }, roster_positions: ['RB'], ...over });
const rosters = [1, 2].map((n) => ({ roster_id: n, owner_id: `u${n}`, settings: { wins: 1, losses: 1, fpts: 10 } }));
const picks = (rounds, from = 0) => Array.from({ length: rounds * 2 }, (_, i) => ({ round: Math.floor(i / 2) + 1, pick_no: i + 1, draft_slot: (i % 2) + 1, roster_id: (i % 2) + 1, player_id: String(from + i) }));
const draft = (id, rounds) => ({ draft_id: id, status: 'complete', type: 'linear', last_picked: 1000, settings: { teams: 2, rounds }, slot_to_roster_id: { 1: 1, 2: 2 } });
const sleeper = {
  '/league/11': league('11', '2025', '10'), // league 10 is gone
  '/league/11/rosters': rosters, '/league/11/users': [{ user_id: 'u1', display_name: 'ann' }, { user_id: 'u2', display_name: 'bob' }],
  '/league/11/drafts': [draft('r', 2), draft('s', 12)], '/draft/r': draft('r', 2), '/draft/r/picks': picks(2, 100), '/draft/s': draft('s', 12), '/draft/s/picks': picks(12),
  '/league/11/matchups/1': [1, 2].map((n) => ({ roster_id: n, matchup_id: 1, points: n * 10 })),
  '/user/u1/leagues/nfl/2026': [{ league_id: '99', previous_league_id: '98' }, { league_id: '12', previous_league_id: '11' }],
  '/league/12': league('12', '2026', '11', { status: 'pre_draft' }), '/league/12/rosters': rosters, '/league/12/users': [{ user_id: 'u1', display_name: 'ann' }],
};

function collect(args, files = {}, over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hof-'));
  try {
    fs.mkdirSync(path.join(dir, 'data'));
    for (const [name, json] of Object.entries({ 'players.json': { 1: { full_name: 'One', position: 'RB' } }, ...files })) fs.writeFileSync(path.join(dir, 'data', name), JSON.stringify(json));
    fs.writeFileSync(path.join(dir, 'fake.mjs'), `const T = ${JSON.stringify({ ...sleeper, ...over })}; globalThis.fetch = async (u) => { const p = String(u).replace('https://api.sleeper.app/v1', ''); const none = /^\\/league\\/1[12]\\/(matchups|transactions|winners_bracket|drafts)|^\\/user\\//.test(p) ? [] : undefined; const got = p in T ? T[p] : none; return got === undefined ? { ok: false, status: 404 } : { ok: true, json: async () => got }; };`);
    const run = spawnSync(process.execPath, ['--import', './fake.mjs', script, ...args], { cwd: dir, encoding: 'utf8' });
    const read = (n) => { const f = path.join(dir, `data/sleeper-${n}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
    return { ...run, history: read('history'), trades: read('trades'), files: fs.readdirSync(path.join(dir, 'data')) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("an old season's id finds the newer one, and a deleted season ends the history", () => {
  const { status, stdout, stderr, history, files } = collect(['11']);
  assert.equal(status, 0, stderr);
  assert.deepEqual(history.map((s) => s.year), [2026, 2025]);
  assert.match(stdout, /League 10 is gone from Sleeper/);
  assert.deepEqual(history[1].teams.map((t) => t.manager), ['ann', 'bob']);
  assert.deepEqual(history[0].teams.map((t) => t.manager), ['ann', 'Team 2']); // a team nobody runs
  assert.ok(['history', 'lineups', 'trades', 'moves'].every((n) => files.includes(`sleeper-${n}.json`)) && !files.some((f) => f.endsWith('.new')));
});

test("a rookie draft beside a dynasty's startup is kept apart", () => {
  const [, s] = collect(['11']).history;
  assert.deepEqual([s.draft.length, s.rookieDraft.length, s.rookieDraft[0].from], [24, 4, 1]);
});

test('the id can be a link, and is remembered; mistakes are one sentence', () => {
  assert.equal(collect(['https://sleeper.com/leagues/11/team']).status, 0);
  assert.equal(collect([], { 'sleeper-history.json': [{ year: 2025, leagueId: '11' }] }).status, 0);
  const wrong = (...a) => { const r = collect(...a); assert.equal(r.status, 1); assert.doesNotMatch(r.stderr, /\n\s+at /); return r.stderr; };
  assert.match(wrong([]), /^Which league\?/);
  assert.match(wrong(['abc']), /^"abc" isn't a league id/);
  assert.match(wrong(['404']), /^Sleeper has no league 404/);
  assert.match(wrong([], { 'league.json': { sleeper: { league: 1221316571582971904 } } }), /in quotes/);
});

test("another league's seasons aren't replaced without --force", () => {
  const other = { 'sleeper-history.json': [{ year: 2025, leagueId: '77', leagueName: 'Work' }] };
  const kept = collect(['11'], other);
  assert.equal(kept.status, 1);
  assert.match(kept.stderr, /holds another league \(Work\)/);
  assert.equal(kept.history[0].leagueId, '77');
  assert.equal(collect(['11', '--force'], other).history[0].leagueId, '12');
});

test('saved seasons are never lost', () => {
  const first = collect(['11']), saved = { 'sleeper-history.json': first.history, 'sleeper-trades.json': { 2025: [{ date: 'Sep 1' }] } };
  const same = (r) => { assert.equal(r.status, 1); assert.deepEqual(r.history, first.history); return r.stderr; };
  // An empty answer is a hiccup, not an empty league.
  for (const what of ['users', 'rosters']) for (const answer of [null, []]) assert.match(same(collect([], saved, { [`/league/11/${what}`]: answer })), /no teams for 2025/);
  assert.match(same(collect([], saved, { '/league/11/drafts': null })), /2025 has 0 draft picks, and 24 are saved/);
  assert.match(same(collect([], saved, { '/league/11/matchups/1': null })), /2025 has 0 games, and 1 are saved/);
  // A season Sleeper deleted stays, with its trades.
  const gone = collect(['12'], saved, { '/league/11': null });
  assert.equal(gone.status, 0, gone.stderr);
  assert.deepEqual(gone.history.map((s) => s.year), [2026, 2025]);
  assert.deepEqual(gone.trades[2025], [{ date: 'Sep 1' }]);
});

test('league.json can leave out the only season saved so far', () => {
  const r = collect(['12'], { 'league.json': { sleeper: { from: 2026 } }, 'sleeper-history.json': [{ year: 2025, leagueId: '11' }] });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.history.map((s) => s.year), [2026]);
});
