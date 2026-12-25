// Collects Yahoo seasons through Yahoo's Fantasy Sports API and merges them into data/yahoo-history.json,
// data/yahoo-lineups.json, data/yahoo-trades.json and data/yahoo-moves.json (adds and drops), leaving other seasons as they were. Only final weeks are read.
// Usage: npm run yahoo -- [--check] [--force] [season ...]   (default: the newest season listed)
// The seasons are in data/league.json: { "yahoo": { "seasons": { "2025": 123456 } } }, each with its league number.
// --check writes nothing and prints what would change, and whether each team's starters add up to its score.
// A season that has less than the saved one, or numbers that contradict each other, is not saved; --force saves it anyway.
// Needs YAHOO_CLIENT_ID, YAHOO_CLIENT_SECRET and YAHOO_REFRESH_TOKEN in the environment.
import fs from 'node:fs';
import { Problem, readJson as read } from '../src/cli.js';
import { yahooClient, collectSeason, merge, check, problems } from '../src/yahoo-api.js';

const args = process.argv.slice(2), dry = args.includes('--check'), force = args.includes('--force');
const rest = args.filter((a) => a !== '--check' && a !== '--force'), odd = rest.find((a) => !/^\d{4}$/.test(a));
if (odd) throw new Problem(`"${odd}" isn't a season or an option. Usage: npm run yahoo -- [--check] [--force] [season ...]`);
const years = rest.map(Number);
const SEASONS = read('data/league.json', {}).yahoo?.seasons ?? {};
if (!Object.keys(SEASONS).length) throw new Problem('List your seasons in data/league.json first: { "yahoo": { "seasons": { "2025": 123456 } } }, each with its Yahoo league number');
if (!years.length) years.push(Math.max(...Object.keys(SEASONS).map(Number)));
for (const y of years) if (!SEASONS[y]) throw new Problem(`No league number for season ${y}; add it to yahoo.seasons in data/league.json`);

let files = { history: read('data/yahoo-history.json', []), lineups: read('data/yahoo-lineups.json', {}), trades: read('data/yahoo-trades.json', {}), moves: read('data/yahoo-moves.json', {}) };
const get = yahooClient(process.env);
for (const year of years) {
  const got = await collectSeason(get, year, SEASONS[year], files.history.find((s) => s.year === year));
  console.log(`${year}: ${got.season.teams.length} teams, final through week ${got.season.finalThrough}, ${got.lineups.length} lineups, ${got.trades.length} trades, ${got.moves.length} adds and drops`);
  if (dry) { console.log(check(files, got).join('\n')); continue; }
  const wrong = problems(files, got);
  if (wrong.length && !force) {
    console.error(`${year} looks wrong, so nothing was saved (--force saves it anyway):\n  ${wrong.join('\n  ')}`);
    process.exit(1);
  }
  files = merge(files, got);
}
if (!dry) {
  // Written beside the old files first, then swapped in, so a full disk or a crash never leaves half a file.
  for (const name of Object.keys(files)) fs.writeFileSync(`data/yahoo-${name}.json.new`, JSON.stringify(files[name]));
  for (const name of Object.keys(files)) fs.renameSync(`data/yahoo-${name}.json.new`, `data/yahoo-${name}.json`);
  console.log('Saved. Run `npm run site` to rebuild the page.');
}
