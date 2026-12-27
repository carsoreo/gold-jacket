// Builds the Hall of Fame page from the league data in data/:
//   yahoo-history.json and/or sleeper-history.json (at least one), plus the matching -lineups.json (player stats)
//   and -trades.json (trades) and -moves.json (adds and drops), managers.json (optional { "other name": "name to show" } aliases) and league.json
//   (optional: name, type, url, yahoo/sleeper { from, through }, sleeper.league, prefer, rivalryGroups, drafts), keepers.json (optional keeper fixes).
// Writes index.html and its images to SITE_OUT (default data/site). LEAGUE_NAME overrides league.json's name (default: Sleeper's, or "Our League"),
// and SITE_URL its url, the address the page is served from (link previews in chats need it to show the image).
// Usage: [SITE_OUT=/srv/hall-of-fame] [LEAGUE_NAME="Our League"] [SITE_URL=https://example.com] npm run site
import crypto from 'node:crypto';
import fs from 'node:fs';
import { buildHistory, headToHead, rivalryGroup } from '../src/history.js';
import { bracket } from './bracket.js';
import { playerStats, nameOnly } from '../src/players.js';
import { tradeStats, addExtraPicks } from '../src/trades.js';
import { waiverStats } from '../src/waivers.js';
import { luckIndex, lineupAccuracy } from '../src/managers.js';
import { Problem, readJson as read } from '../src/cli.js';
import { sleeperPlayers } from '../src/sleeper-players.js';
import { dynastyValues } from '../src/dynasty-values.js';
import { leagueType, TYPES } from '../src/league-type.js';
import { chooseSeasons, pickByYear, applyKeeperFixes } from '../src/sources.js';

const out = process.env.SITE_OUT ?? 'data/site';

// Seasons can come from Yahoo, Sleeper or both (a league that changed platforms); data/league.json says which
// platform covers which years (see src/sources.js). Lineups and trades follow the platform of their season.
const config = read('data/league.json', {});
const collected = { yahoo: read('data/yahoo-history.json', []), sleeper: read('data/sleeper-history.json', []) };
const seasons = chooseSeasons(collected, config);
if (!seasons.length) throw new Problem(Object.values(collected).some((s) => s.length) ? 'No seasons to show: "from" and "through" in data/league.json leave out every season in data/'
  : 'No league data yet: run `npm run sleeper -- <league id>`, or collect a Yahoo league first (see README.md)');
for (const miss of applyKeeperFixes(seasons, read('data/keepers.json', {}))) console.warn(`keepers.json: no pick named ${miss}`);
const both = (name) => ({ yahoo: read(`data/yahoo-${name}.json`, {}), sleeper: read(`data/sleeper-${name}.json`, {}) });
const h = buildHistory(seasons, read('data/managers.json', {}));
const lineups = pickByYear(seasons, both('lineups'));
const tradeData = pickByYear(seasons, both('trades'));

// Sleeper's player list gives positions for drafted players who never started.
const sleeperList = Object.keys(lineups).length ? await sleeperPlayers() : {};
const positions = {};
for (const p of Object.values(sleeperList)) {
  if (!['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(p.position)) continue;
  const n = p.position === 'DEF' ? p.last_name : p.full_name; // Yahoo calls defenses by nickname ("Patriots")
  if (n) positions[nameOnly(n)] ??= p.position;
}
// What kind of league it is; a dynasty league's players and picks are priced by today's dynasty market.
const type = leagueType(h.seasons, config.type);
if (config.type && !TYPES.includes(String(config.type).toLowerCase())) console.warn(`league.json: "type" has to be ${TYPES.join(', ').replace(/, (\w+)$/, ' or $1')}, not "${config.type}". Going by the data instead: ${type}.`);
const values = type === 'dynasty' && Object.keys(lineups).length ? await dynastyValues() : null;
const players = playerStats(h, lineups, 10, positions, { type, values });
for (const miss of addExtraPicks(h, tradeData, read('data/extra-picks.json', {}))) console.warn(`extra-picks.json: no single trade matches ${miss}`);
const trades = tradeStats(h, lineups, tradeData, { positions, drafts: config.drafts, type: type === 'keeper' ? undefined : type, values });
const waivers = waiverStats(h, lineups, pickByYear(seasons, both('moves')));

const names = h.managers.map((m) => m.manager);
const rivalries = {};
for (const a of names) for (const b of names) if (a !== b) {
  const r = headToHead(h, a, b);
  if (r.games.length) rivalries[`${a}|${b}`] = { w: r.wins, l: r.losses, t: r.ties, games: r.games.map((g) => [g.year, g.week, g.playoff ? 1 : 0, g.me.points, g.them.points]) };
}
// league.json "rivalryGroups": [{ title, managers }], managers named as the site shows them, for the Rivalries tab.
const groups = (config.rivalryGroups ?? []).filter((g) => {
  const unknown = (g.managers ?? []).filter((n) => !names.includes(n));
  if ((g.managers?.length ?? 0) >= 2 && !unknown.length) return true;
  console.warn(`league.json rivalry group "${g.title}": needs two or more managers from the site${unknown.length ? `; no manager named ${unknown.join(', ')}` : ''}`);
});
const league = process.env.LEAGUE_NAME ?? config.name ?? (seasons.findLast((s) => s.leagueName)?.leagueName.replace(/^20\d\d\s+(?=\S)|(?<=\S)\s+20\d\d$/, '') || 'Our League'); // "2025 Dads" is every season's page
const ofDraft = (d) => [d.round, d.pick, d.player, d.manager, d.keeper ? 1 : 0, ...(d.cost != null ? [d.cost] : [])];
const live = h.seasons.findLast((s) => !s.complete && s.games.length);
const data = {
  league, type, built: new Date().toISOString(), // shown in the reader's own time zone
  through: live ? { year: live.year, week: Math.max(...live.games.map((g) => g.week)) } : null, // the season in progress and its last counted week
  median: h.seasons.some((s) => s.median), // standings there count a second game each week, against the median score
  platforms: [...new Set(seasons.map((x) => ({ yahoo: 'Yahoo', sleeper: 'Sleeper' })[x.platform]))],
  managers: h.managers, records: h.records, awards: h.awards, rivalries, players, trades, waivers,
  luck: luckIndex(h), accuracy: lineupAccuracy(h, lineups, positions),
  rivalryGroups: groups.map((g) => ({ title: g.title, ...rivalryGroup(h, g.managers) })),
  seasons: h.seasons.map((s) => ({ year: s.year, complete: s.complete, champion: s.champion?.manager, ...(s.games.length ? {} : { ahead: true }), teams: s.teams, bracket: bracket(s), draft: s.draft.map(ofDraft), ...(s.auction ? { auction: true } : {}), ...(s.rookieDraft ? { rookies: s.rookieDraft.map(ofDraft) } : {}) })),
};

// The site's address, for the tags that need an absolute one.
const siteUrl = (() => {
  const given = process.env.SITE_URL || config.url;
  if (!given) return null;
  try {
    const u = new URL(given);
    if (!/^https?:$/.test(u.protocol)) throw new Error('not http');
    u.hash = u.search = '';
    if (!/\/$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/index\.html$/, '') + '/';
    return u.href;
  } catch {
    console.warn(`Site address "${given}" isn't an http(s) address, so link previews go without an image.`);
    return null;
  }
})();

// Head tags are written here, not by the page's script: chat apps read them without running it.
const attr = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const title = `${league} Hall of Fame`;
const years = h.seasons.length > 1 ? `${h.seasons[0].year} to ${h.seasons.at(-1).year}` : h.seasons[0].year;
const about = `Champions, all-time standings, records, head-to-head results and drafts for ${league}, ${years}.`;
const meta = (key, name, content) => `<meta ${key}="${name}" content="${attr(content)}">`;
const head = [
  `<title>${attr(title)}</title>`,
  meta('name', 'description', about),
  meta('property', 'og:type', 'website'), meta('property', 'og:site_name', title), meta('property', 'og:title', title), meta('property', 'og:description', about),
  ...(siteUrl ? [
    `<link rel="canonical" href="${attr(siteUrl)}">`,
    meta('property', 'og:url', siteUrl), meta('property', 'og:image', `${siteUrl}social-card.png`),
    meta('property', 'og:image:width', 1200), meta('property', 'og:image:height', 630), meta('property', 'og:image:alt', 'Hall of Fame, painted on a football field'),
  ] : []),
  meta('name', 'twitter:card', siteUrl ? 'summary_large_image' : 'summary'),
].join('\n');
// So is the masthead, which then shows before the script has run.
const count = (n, word) => `<span>${n} ${word}${n === 1 ? '' : 's'}</span>`;
const longest = Math.max(...league.split(/[\s-]+/).map((word) => word.length));
const masthead = `<h1 style="--longest: ${longest}">${attr(league)}</h1><p><b>Hall of Fame</b><span>Est. ${h.seasons[0].year}</span>${count(h.seasons.length, 'season')}${count(names.length, 'manager')}</p>`;

// Fonts go into the page itself, so it stays one file and asks no other server for anything.
const site = new URL('../site/', import.meta.url);
const fonts = [['Saira Stencil One', 400, 'saira-stencil-one-400'], ['Saira Condensed', 600, 'saira-condensed-600'], ['Saira Condensed', 800, 'saira-condensed-800'], ['Source Sans 3', 400, 'source-sans-3-400'], ['Source Sans 3', 700, 'source-sans-3-700']]
  .map(([family, weight, file]) => `@font-face { font-family: '${family}'; font-weight: ${weight}; font-display: block; src: url(data:font/woff2;base64,${fs.readFileSync(new URL(`fonts/${file}.woff2`, site), 'base64')}) format('woff2'); }`).join('\n  ');

// Replacements are functions because names in the data may hold "$&" and the like, which a plain string would expand.
let html = fs.readFileSync(new URL('template.html', site), 'utf8').replaceAll('\r\n', '\n')
  .replace('<!--HEAD-->', () => head)
  .replace('<!--MASTHEAD-->', () => masthead)
  .replace('/*FONTS*/', () => fonts)
  .replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c'));
// Only the page's own script may run, so nothing that slips in through the data ever could.
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
html = html.replace('SCRIPT_HASH', () => `'sha256-${crypto.createHash('sha256').update(script).digest('base64')}'`);

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(`${out}/index.html.new`, html); // swapped in whole, so a visitor never gets half a page
fs.renameSync(`${out}/index.html.new`, `${out}/index.html`);
for (const image of ['social-card.png', 'apple-touch-icon.png']) fs.copyFileSync(new URL(`images/${image}`, site), `${out}/${image}`);
console.log(`Built ${out}/index.html: ${h.seasons.length} season${h.seasons.length === 1 ? '' : 's'}, ${names.length} managers${players ? ', player stats' : ''}${trades ? ', trades' : ''}${waivers ? ', waivers' : ''}.`);
