// Collects a Sleeper league's history from Sleeper's public API, following each season back to the one before it, and
// forward to newer ones when the id is an old season's.
// Usage: npm run sleeper -- [league id]   (from sleeper.com/leagues/<id>; any season's will do)
// After the first time the id can be left out: it goes on from the seasons already saved. Saved
// seasons that Sleeper no longer has are kept. It saves nothing when data/ holds another league, or when a season comes
// back with less than is saved; --force saves anyway.
// Writes data/sleeper-history.json, -lineups.json, -trades.json and -moves.json (adds and drops).
import fs from 'node:fs';
import { toSeason, toLineups, toTrades, toMoves, lastWeek } from '../src/sleeper.js';
import { Problem, readJson } from '../src/cli.js';
import { inRange } from '../src/sources.js';
import { sleeperPlayers } from '../src/sleeper-players.js';

const API = 'https://api.sleeper.app/v1';
async function get(path, { missing, optional } = {}) {
  for (let tries = 1; ; tries++) {
    const res = await fetch(API + path).catch((err) => ({ status: err.cause?.code ?? err.message }));
    if (res.ok) return res.json();
    if (res.status === 404 && optional) return null;
    if (res.status === 404 && missing) throw new Problem(missing);
    if (tries === 3 || (res.status >= 400 && res.status < 500 && res.status !== 429)) throw new Problem(`Sleeper answered ${res.status} for ${path}. Try again later.`);
    await new Promise((r) => setTimeout(r, tries * 2000));
  }
}

// data/league.json can set the league id and which seasons to keep: { "sleeper": { "league", "from", "through" } }.
const { sleeper: range = {} } = readJson('data/league.json', {});
if (typeof range.league === 'number') throw new Problem('data/league.json: put the Sleeper league id in quotes. It\'s too long for a plain number, so its last digits get lost.');
const saved = readJson('data/sleeper-history.json', []), force = process.argv.includes('--force');
const given = process.argv.slice(2).find((a) => a !== '--force') ?? range.league;
let start = given == null ? saved.toSorted((a, b) => b.year - a.year)[0]?.leagueId : /^(\d+)$|leagues\/(\d+)/.exec(given)?.slice(1).find(Boolean); // the id, or the league's address
if (!start) throw new Problem(given == null ? 'Which league? npm run sleeper -- <league id>, the number in sleeper.com/leagues/<league id>' : `"${given}" isn't a league id. It's the number in sleeper.com/leagues/<league id>.`);

// Sleeper gives a league a new id every season and only links back. The next one is in its members' league lists.
async function nextSeason(id) {
  const none = `Sleeper has no league ${id}. The id is the number in sleeper.com/leagues/<league id>.`;
  const { season } = await get(`/league/${id}`, { missing: none }) ?? {};
  if (!season) throw new Problem(none);
  for (const { owner_id: user } of (await get(`/league/${id}/rosters`, { optional: true }) ?? []).filter((r) => r.owner_id).slice(0, 4)) {
    const found = (await get(`/user/${user}/leagues/nfl/${Number(season) + 1}`, { optional: true }) ?? []).find((l) => l.previous_league_id === id);
    if (found) return found.league_id;
  }
}
for (let next; (next = await nextSeason(start)); start = next) console.log(`League ${start} has a newer season: ${next}`);

const players = await sleeperPlayers({ required: true });
const seen = new Set(); // every season of this league, kept or not
const files = { history: [], lineups: {}, trades: {}, moves: {} };
for (let id = start; id && id !== '0';) {
  const league = await get(`/league/${id}`, { optional: true });
  if (!league?.season) { console.log(`League ${id} is gone from Sleeper, so nothing older can be collected.`); break; }
  const year = Number(league.season);
  seen.add(id);
  if (range.from != null && year < range.from) { console.log(`${year}: skipped, before sleeper.from (${range.from})`); break; } // the rest are older still
  if (range.through != null && year > range.through) { console.log(`${year}: skipped, after sleeper.through (${range.through})`); id = league.previous_league_id; continue; }
  const weeks = Array.from({ length: lastWeek(league) }, (_, i) => i + 1);
  const byWeek = async (list, what) => Object.fromEntries(await Promise.all(list.map(async (w) => [w, await get(`/league/${id}/${what}/${w}`) ?? []])));
  const some = async (what) => await get(`/league/${id}/${what}`) ?? [];
  const [users, rosters, bracket, drafts, matchups, transactions] = await Promise.all([
    some('users'), some('rosters'), some('winners_bracket'), some('drafts'),
    byWeek(weeks, 'matchups'), byWeek([0, ...Array.from({ length: 18 }, (_, i) => i + 1)], 'transactions'), // trades go on after the last game
  ]);
  if (!users.length || !rosters.length) throw new Problem(`Sleeper sent no teams for ${year}, so nothing was saved. Try again later.`);
  // A season can have more than one finished draft. The longest is the one that counts; beside a dynasty's startup, a
  // short one is its rookie draft.
  const [done, second] = (await Promise.all(drafts.filter((d) => d.status === 'complete').map(async (d) => ({ draft: await get(`/draft/${d.draft_id}`), picks: await get(`/draft/${d.draft_id}/picks`) ?? [] }))))
    .toSorted((a, b) => b.picks.length - a.picks.length);
  const long = (d) => d.picks.length > rosters.length * 10, rookies = league.settings?.type === 2 && second?.picks.length && long(done) && !long(second) ? second : null;
  const complete = league.status === 'complete';
  const season = toSeason({ league, users, rosters, matchups, bracket, picks: done?.picks, draft: done?.draft, rookies, complete }, players);
  files.history.push(season);
  files.lineups[year] = toLineups({ league, matchups }, players);
  files.trades[year] = toTrades({ league, rosters, users, transactions, split: rookies && done.draft?.last_picked }, players);
  files.moves[year] = toMoves({ league, transactions, draft: done?.draft }, players);
  console.log(`${year}: ${league.name.trim()}, ${rosters.length} teams, ${season.weeks.filter((w) => w.games.length).length} weeks, ${season.draft.length} picks, ${files.trades[year].length} trades, ${files.moves[year].length} adds and drops${complete ? '' : ' (in progress)'}`);
  id = league.previous_league_id;
}

if (!files.history.length) {
  console.log('Nothing to save: no Sleeper seasons in the years data/league.json allows. Existing files were left alone.');
  process.exit(0);
}
const sameLeague = saved.some((s) => seen.has(s.leagueId));
if (saved.length && !force && !sameLeague) {
  throw new Problem(`data/ holds another league (${saved[0].leagueName ?? saved[0].leagueId}), so nothing was saved. Use a second copy of this folder for this one, or add --force to replace it.`);
}
// What's saved is never lost: a season that shrank stops everything, and one Sleeper no longer has stays as it was.
if (sameLeague) {
  const size = (s) => ({ teams: s.teams?.length ?? 0, games: s.weeks?.flatMap((w) => w.games).length ?? 0, 'draft picks': s.draft?.length ?? 0 });
  const less = files.history.flatMap((s) => {
    const old = saved.find((x) => x.leagueId === s.leagueId), now = size(s);
    return old ? Object.entries(size(old)).filter(([what, n]) => now[what] < n).map(([what, n]) => `${s.year} has ${now[what]} ${what}, and ${n} are saved`) : [];
  });
  if (less.length && !force) throw new Problem(`Sleeper sent less than before, so nothing was saved (--force saves it anyway):\n  ${less.join('\n  ')}`);
  for (const old of saved.filter((s) => inRange(range, s.year) && !files.history.some((x) => x.year === s.year))) {
    files.history.push(old);
    for (const name of ['lineups', 'trades', 'moves']) files[name][old.year] = readJson(`data/sleeper-${name}.json`, {})[old.year] ?? [];
    console.log(`${old.year}: kept as saved`);
  }
  files.history.sort((a, b) => b.year - a.year);
}
fs.mkdirSync('data', { recursive: true });
// Written beside the old files first, then swapped in, so a full disk or a crash never leaves half a file.
for (const [name, json] of Object.entries(files)) fs.writeFileSync(`data/sleeper-${name}.json.new`, JSON.stringify(json));
for (const name of Object.keys(files)) fs.renameSync(`data/sleeper-${name}.json.new`, `data/sleeper-${name}.json`);
console.log(`Saved ${files.history.length} Sleeper season${files.history.length === 1 ? '' : 's'} to data/. Run \`npm run site\` to build the page.`);
