// Collects Yahoo seasons through Yahoo's Fantasy Sports API and merges them into data/yahoo-history.json,
// data/yahoo-lineups.json, data/yahoo-trades.json and data/yahoo-moves.json (adds and drops), leaving other seasons as they were. Only final weeks are read.
// Usage: npm run yahoo -- [--check] [season ...]   (default: the newest season below)
// --check writes nothing and prints what would change, and whether each team's starters add up to its score.
// Needs YAHOO_CLIENT_ID, YAHOO_CLIENT_SECRET and YAHOO_REFRESH_TOKEN in the environment.
import fs from 'node:fs';
import { yahooClient, collectSeason, merge, check } from '../src/yahoo-api.js';

const SEASONS = { 2020: 20528, 2021: 23769, 2022: 137985, 2023: 353218, 2024: 64015, 2025: 294769, 2026: 190200 }; // season: league number

const args = process.argv.slice(2), dry = args.includes('--check');
const years = args.filter((a) => a !== '--check').map(Number);
if (!years.length) years.push(Math.max(...Object.keys(SEASONS).map(Number)));
for (const y of years) if (!SEASONS[y]) throw new Error(`No league number for season ${y}; add it to SEASONS in scripts/yahoo.js`);

const read = (f, empty) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : empty);
let files = { history: read('data/yahoo-history.json', []), lineups: read('data/yahoo-lineups.json', {}), trades: read('data/yahoo-trades.json', {}), moves: read('data/yahoo-moves.json', {}) };
const get = yahooClient(process.env);
for (const year of years) {
  const got = await collectSeason(get, year, SEASONS[year], files.history.find((s) => s.year === year));
  console.log(`${year}: ${got.season.teams.length} teams, final through week ${got.season.finalThrough}, ${got.lineups.length} lineups, ${got.trades.length} trades, ${got.moves.length} adds and drops`);
  if (dry) console.log(check(files, got).join('\n'));
  else files = merge(files, got);
}
if (!dry) {
  fs.writeFileSync('data/yahoo-history.json', JSON.stringify(files.history));
  fs.writeFileSync('data/yahoo-lineups.json', JSON.stringify(files.lineups));
  fs.writeFileSync('data/yahoo-trades.json', JSON.stringify(files.trades));
  fs.writeFileSync('data/yahoo-moves.json', JSON.stringify(files.moves));
  console.log('Saved. Run `npm run site` to rebuild the page.');
}
