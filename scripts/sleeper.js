// Collects a Sleeper league's history from Sleeper's public API, following each season back to the one before it, and
// forward to newer ones when the id is an old season's.
// Usage: npm run sleeper -- [league id]   (from sleeper.com/leagues/<id>; any season's will do)
// After the first time the id can be left out: it goes on from the seasons already saved.
// Writes data/sleeper-history.json, -lineups.json, -trades.json and -moves.json (adds and drops).
import fs from 'node:fs';
import { toSeason, toLineups, toTrades, toMoves, lastWeek } from '../src/sleeper.js';
import { sleeperPlayers } from '../src/sleeper-players.js';

const API = 'https://api.sleeper.app/v1';
async function get(path) {
  for (let tries = 1; ; tries++) {
    const res = await fetch(API + path).catch((err) => ({ status: err.cause?.code ?? err.message }));
    if (res.ok) return res.json();
    if (tries === 3 || (res.status >= 400 && res.status < 500 && res.status !== 429)) throw new Error(`Sleeper said ${res.status} for ${path}`);
    await new Promise((r) => setTimeout(r, tries * 2000));
  }
}

// data/league.json can set the league id and which seasons to keep: { "sleeper": { "league", "from", "through" } }.
const { sleeper: range = {} } = fs.existsSync('data/league.json') ? JSON.parse(fs.readFileSync('data/league.json', 'utf8')) : {};
const saved = fs.existsSync('data/sleeper-history.json') ? JSON.parse(fs.readFileSync('data/sleeper-history.json', 'utf8')) : [];
let start = process.argv[2] ?? range.league ?? saved.toSorted((a, b) => b.year - a.year)[0]?.leagueId;
if (!start) throw new Error('Usage: npm run sleeper -- <league id>  (or set sleeper.league in data/league.json)');
if (!/^\d+$/.test(start)) throw new Error(`"${start}" isn't a league id: it's the number in sleeper.com/leagues/<league id>`);

// Sleeper gives a league a new id every season and only links back. The next one is in its members' league lists.
async function nextSeason(id) {
  const { season } = await get(`/league/${id}`) ?? {};
  if (!season) throw new Error(`Sleeper has no league ${id}`);
  for (const { owner_id: user } of (await get(`/league/${id}/rosters`) ?? []).filter((r) => r.owner_id).slice(0, 4)) {
    const found = (await get(`/user/${user}/leagues/nfl/${Number(season) + 1}`) ?? []).find((l) => l.previous_league_id === id);
    if (found) return found.league_id;
  }
}
for (let next; (next = await nextSeason(start)); start = next) console.log(`League ${start} has a newer season: ${next}`);

const players = await sleeperPlayers({ required: true });
const files = { history: [], lineups: {}, trades: {}, moves: {} };
for (let id = start; id && id !== '0';) {
  const league = await get(`/league/${id}`);
  const year = Number(league.season);
  if (range.from != null && year < range.from) { console.log(`${year}: skipped, before sleeper.from (${range.from})`); break; } // the rest are older still
  if (range.through != null && year > range.through) { console.log(`${year}: skipped, after sleeper.through (${range.through})`); id = league.previous_league_id; continue; }
  const weeks = Array.from({ length: lastWeek(league) }, (_, i) => i + 1);
  const byWeek = async (list, what) => Object.fromEntries(await Promise.all(list.map(async (w) => [w, await get(`/league/${id}/${what}/${w}`) ?? []])));
  const [users, rosters, bracket, drafts, matchups, transactions] = await Promise.all([
    get(`/league/${id}/users`), get(`/league/${id}/rosters`), get(`/league/${id}/winners_bracket`), get(`/league/${id}/drafts`),
    byWeek(weeks, 'matchups'), byWeek([0, ...Array.from({ length: 18 }, (_, i) => i + 1)], 'transactions'), // trades go on after the last game
  ]);
  // A season can have more than one draft (rookies apart from a startup, or one that was abandoned): the longest finished one.
  const done = (await Promise.all((drafts ?? []).filter((d) => d.status === 'complete').map(async (d) => ({ draft: await get(`/draft/${d.draft_id}`), picks: await get(`/draft/${d.draft_id}/picks`) ?? [] }))))
    .toSorted((a, b) => b.picks.length - a.picks.length)[0];
  const complete = league.status === 'complete';
  const season = toSeason({ league, users, rosters, matchups, bracket, picks: done?.picks, draft: done?.draft, complete }, players);
  files.history.push(season);
  files.lineups[year] = toLineups({ league, matchups }, players);
  files.trades[year] = toTrades({ league, rosters, users, transactions }, players);
  files.moves[year] = toMoves({ league, transactions }, players);
  console.log(`${year}: ${league.name.trim()}, ${rosters.length} teams, ${season.weeks.filter((w) => w.games.length).length} weeks, ${season.draft.length} picks, ${files.trades[year].length} trades, ${files.moves[year].length} adds and drops${complete ? '' : ' (in progress)'}`);
  id = league.previous_league_id;
}

if (!files.history.length) {
  console.log('Nothing to save: no Sleeper seasons in the years data/league.json allows. Existing files were left alone.');
  process.exit(0);
}
fs.mkdirSync('data', { recursive: true });
// Written beside the old files first, then swapped in, so a full disk or a crash never leaves half a file.
for (const [name, json] of Object.entries(files)) fs.writeFileSync(`data/sleeper-${name}.json.new`, JSON.stringify(json));
for (const name of Object.keys(files)) fs.renameSync(`data/sleeper-${name}.json.new`, `data/sleeper-${name}.json`);
console.log(`Saved ${files.history.length} Sleeper season${files.history.length === 1 ? '' : 's'} to data/. Run \`npm run site\` to build the page.`);
