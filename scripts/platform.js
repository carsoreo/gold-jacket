// Prints which platform the newest season comes from, "sleeper" or "yahoo", for refresh.sh.
import { readJson } from '../src/cli.js';
import { newestPlatform } from '../src/sources.js';

console.log(newestPlatform({ yahoo: readJson('data/yahoo-history.json', []), sleeper: readJson('data/sleeper-history.json', []) }, readJson('data/league.json', {})));
