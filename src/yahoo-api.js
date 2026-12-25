// Reads a Yahoo season through Yahoo's Fantasy Sports API and turns it into the same shapes the browser scripts
// (scripts/yahoo-*-browser.js) save: a season for yahoo-history.json, lineup rows for yahoo-lineups.json and trades
// for yahoo-trades.json, plus adds and drops for yahoo-moves.json. Only final weeks are read. Used by scripts/yahoo.js.
import { Problem } from './problem.js';

const TOKEN_URL = 'https://api.login.yahoo.com/oauth2/get_token';
const API = 'https://fantasysports.yahooapis.com/fantasy/v2/';
const REDIRECT_URI = 'https://localhost:8080'; // must match the Yahoo app's redirect URI
const BENCH = new Set(['BN', 'IR']);

const clean = (s) => String(s ?? '').replace(/[-]/g, '').replace(/\s+/g, ' ').trim(); // Yahoo icon glyphs live in the private-use range
const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const num = (x) => (x == null || x === '' ? null : Number(x));
const teamId = (key) => Number(String(key).match(/\.t\.(\d+)$/)?.[1]);

// Yahoo's JSON wraps everything in arrays of one-key objects and {"0": …, "count": n} maps. This turns those into
// plain objects and arrays. Repeated one-key wrappers ([{pick}, {pick}]) are a list; other arrays are one object in pieces.
export function flatten(x) {
  if (Array.isArray(x)) {
    if (!x.length) return [];
    const parts = x.map(flatten).filter((v) => v && typeof v === 'object' && !Array.isArray(v));
    const keys = parts.map(Object.keys);
    if (parts.length > 1 && keys.every((k) => k.length === 1 && k[0] === keys[0][0])) return parts;
    return Object.assign({}, ...parts);
  }
  if (!x || typeof x !== 'object') return x;
  // A list is {"0": …, "count": n}; a roster position also has a count but no numbered keys.
  if ('count' in x && Object.keys(x).every((k) => k === 'count' || /^\d+$/.test(k))) return Object.keys(x).filter((k) => /^\d+$/.test(k)).map((k) => flatten(x[k]));
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    if (/^\d+$/.test(k)) Object.assign(out, flatten(v));
    else out[k] = flatten(v);
  }
  return out;
}

// get(path) for the API, signed in with the OAuth2 refresh token. One request at a time with a pause between them,
// and a growing wait when Yahoo throttles (999, 429) or fails (5xx).
export function yahooClient(env, { fetch = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const missing = ['YAHOO_CLIENT_ID', 'YAHOO_CLIENT_SECRET', 'YAHOO_REFRESH_TOKEN'].filter((k) => !env[k]);
  if (missing.length) throw new Problem(`Missing ${missing.join(', ')} in the environment`);
  let token = null;
  const accessToken = async () => {
    if (token && Date.now() < token.expires) return token.value;
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${env.YAHOO_CLIENT_ID}:${env.YAHOO_CLIENT_SECRET}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: env.YAHOO_REFRESH_TOKEN, redirect_uri: REDIRECT_URI }),
    });
    if (!res.ok) throw new Problem(`Yahoo token refresh: HTTP ${res.status}`);
    const json = await res.json();
    token = { value: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1000 };
    return token.value;
  };
  return async function get(path) {
    for (let i = 0; ; i++) {
      await wait(1000);
      const res = await fetch(`${API}${path}?format=json`, { headers: { Authorization: `Bearer ${await accessToken()}` } });
      if (res.ok) return flatten((await res.json()).fantasy_content);
      if (!(res.status === 999 || res.status === 429 || res.status >= 500) || i >= 5) throw new Problem(`Yahoo said HTTP ${res.status} for ${path}`);
      console.log(`Yahoo said HTTP ${res.status} for ${path}; waiting ${30 * 2 ** i}s`);
      await wait(30000 * 2 ** i);
    }
  };
}

// "Nov 21, 11:02 pm", like Yahoo's transactions page, always in US Eastern time (the NFL's clock) so a server
// on UTC puts a late-night move in the same week as a PC does.
export function tradeDate(seconds) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
    .formatToParts(new Date(seconds * 1000)).map((p) => [p.type, p.value]));
  return `${part.month} ${part.day}, ${part.hour}:${part.minute} ${part.dayPeriod.toLowerCase()}`;
}

// One season: { season, lineups, trades, moves }. `old` is the season already in yahoo-history.json, if any: managers and
// keeper flags come from it, since the browser read those from pages the API doesn't mirror exactly.
export async function collectSeason(get, year, leagueId, old = {}) {
  const gameKey = arr((await get(`games;game_codes=nfl;seasons=${year}`)).games)[0]?.game?.game_key;
  if (!gameKey) throw new Problem(`Yahoo has no NFL game for ${year}`);
  const key = `${gameKey}.l.${leagueId}`;
  const { league } = await get(`league/${key}`);
  const finalThrough = Number(league.is_finished) ? Number(league.end_week) : Number(league.current_week) - 1;
  const { settings } = (await get(`league/${key}/settings`)).league;
  const { standings } = (await get(`league/${key}/standings`)).league;

  const before = new Map((old.teams ?? []).map((t) => [t.id, t]));
  const teams = arr(standings.teams).map(({ team: t }) => {
    const id = teamId(t.team_key), st = t.team_standings ?? {}, o = st.outcome_totals ?? {};
    const manager = before.get(id)?.manager ?? clean(arr(t.managers)[0]?.manager?.nickname); // nickname only, never email
    return { id, name: clean(t.name), manager, rank: num(st.rank), wins: Number(o.wins), losses: Number(o.losses), ties: Number(o.ties), pf: Number(st.points_for), pa: Math.round(st.points_against * 100) / 100 }; // Yahoo sends points against with float noise (1432.1199999999997)
  });
  const keys = arr(standings.teams).map(({ team: t }) => t.team_key);

  const weeks = [], lineups = [];
  for (let w = Number(league.start_week); w <= Number(league.end_week); w++) {
    if (w > finalThrough) { weeks.push({ week: w, games: [] }); continue; } // not final yet: a later run fills it
    const { scoreboard } = (await get(`league/${key}/scoreboard;week=${w}`)).league;
    weeks.push({ week: w, games: arr(scoreboard.matchups).map(({ matchup }) => arr(matchup.teams).map(({ team }) => ({ team: teamId(team.team_key), points: Number(team.team_points?.total ?? 0) }))) });
    for (const tk of keys) {
      const { roster } = (await get(`team/${tk}/roster;week=${w}/players/stats;type=week;week=${w}`)).team;
      lineups.push({ w, t: teamId(tk), p: arr(roster.players).map(({ player: p }) => {
        const def = p.display_position === 'DEF';
        // The browser saved a defense by its nickname ("Chargers") with no id. shortcut: last word of the team name, unchecked against the live API.
        return [def ? null : Number(p.player_id), def ? clean(p.editorial_team_full_name).split(' ').at(-1) : clean(p.name?.full), p.selected_position?.position, num(p.player_points?.total)];
      }) });
    }
  }

  const results = arr((await get(`league/${key}/draftresults`)).league.draft_results).map((d) => d.draft_result).filter((d) => d?.player_key);
  const names = new Map();
  for (let i = 0; i < results.length; i += 25) {
    const batch = results.slice(i, i + 25).map((d) => d.player_key).join(',');
    for (const { player } of arr((await get(`league/${key}/players;player_keys=${batch}`)).league.players)) names.set(player.player_key, clean(player.name?.full));
  }
  const keepers = new Set((old.draft ?? []).filter((d) => d.keeper).map((d) => `${d.round}.${d.pick}`)); // the API has no keeper flag
  const draft = results.map((d) => {
    const round = Number(d.round), pick = (Number(d.pick) - 1) % teams.length + 1; // the browser saved the pick within its round
    return { round, pick, player: names.get(d.player_key) ?? '', team: teamId(d.team_key), keeper: keepers.has(`${round}.${pick}`) };
  });

  const roster = arr(settings.roster_positions).map((r) => r.roster_position).flatMap((r) => Array(Number(r.count)).fill(r.position));
  const season = { ...old, year, leagueId, teams, finalThrough, playoffTeams: num(settings.num_playoff_teams), playoffStart: num(settings.playoff_start_week), rosterPositions: roster.join(', '), weeks, draft };
  return { season, lineups, trades: toTrades((await get(`league/${key}/transactions;types=trade`)).league.transactions),
    moves: toMoves((await get(`league/${key}/transactions;types=add,drop`)).league.transactions) };
}

// Each side lists what that team received. Sides go tradee then trader, as Yahoo's transactions page lists them.
// A pick shows "(from …)" when its original owner isn't the team sending it. Both match the 2026 league's saved trades.
export function toTrades(transactions) {
  return arr(transactions).map((x) => x.transaction).filter((t) => t?.status === 'successful').map((t) => {
    const players = arr(t.players).map(({ player: p }) => ({ to: arr(p.transaction_data)[0]?.destination_team_key, item: [clean(p.name?.full), p.display_position ?? null] }));
    const picks = arr(t.picks).map((x) => x.pick);
    return {
      sides: [t.tradee_team_key, t.trader_team_key].map((k) => ({
        team: teamId(k),
        players: players.filter((p) => p.to === k).map((p) => p.item),
        picks: picks.filter((p) => p.destination_team_key === k).map((p) => `Round ${p.round}${p.original_team_key && p.original_team_key !== p.source_team_key ? ` (from ${clean(p.original_team_name)})` : ''}`),
      })),
      date: tradeDate(Number(t.timestamp)),
    };
  });
}

// Adds and drops, oldest first: { date, team, adds: [[name, pos, 'waivers' | 'freeagents']], drops: [[name, pos]] }.
// Yahoo names a defense by its nickname here ("Chargers"), the same name the lineups use.
export function toMoves(transactions) {
  return arr(transactions).map((x) => x.transaction).filter((t) => t?.status === 'successful').toSorted((a, b) => a.timestamp - b.timestamp).map((t) => {
    const players = arr(t.players).map(({ player: p }) => ({ ...arr(p.transaction_data)[0], item: [clean(p.name?.full), p.display_position ?? null] }));
    const adds = players.filter((p) => p.type === 'add'), drops = players.filter((p) => p.type === 'drop');
    return { date: tradeDate(Number(t.timestamp)), team: teamId(adds[0]?.destination_team_key ?? drops[0]?.source_team_key),
      adds: adds.map((p) => [...p.item, p.source_type]), drops: drops.map((p) => p.item) };
  }).filter((m) => m.team);
}

// Puts a collected season into the saved files, leaving other seasons as they were.
export function merge(files, { season, lineups, trades, moves = [] }) {
  const history = files.history.filter((s) => s.year !== season.year).concat(season).toSorted((a, b) => a.year - b.year);
  return { history, lineups: { ...files.lineups, [season.year]: lineups }, trades: { ...files.trades, [season.year]: trades }, moves: { ...files.moves, [season.year]: moves } };
}

// Team-weeks whose starters don't add up to the team's score.
const mismatches = ({ season, lineups }) => {
  const scores = new Map(season.weeks.flatMap((w) => w.games.flat().map((g) => [`${w.week}.${g.team}`, g.points])));
  return lineups.flatMap((r) => {
    const team = scores.get(`${r.w}.${r.t}`), sum = r.p.filter((p) => !BENCH.has(p[2])).reduce((a, p) => a + (p[3] ?? 0), 0);
    return team != null && Math.abs(sum - team) > 0.005 ? [`week ${r.w}, team ${r.t}: starters ${sum.toFixed(2)}, score ${team}`] : [];
  });
};

// Reasons not to save a collected season, for runs nobody is watching: Yahoo answered, but with less than is
// already saved or with numbers that contradict each other. Empty when it is fine.
export function problems(files, got) {
  const { season, lineups, trades = [], moves = [] } = got, year = season.year, final = season.finalThrough;
  const old = files.history.find((s) => s.year === year);
  const out = [];
  if (!season.teams.length) out.push('no teams');
  if (old?.teams?.length > season.teams.length) out.push(`${season.teams.length} teams, ${old.teams.length} saved`);
  if (!Number.isInteger(final)) out.push('no final week');
  if (old?.finalThrough > final) out.push(`final through week ${final}, week ${old.finalThrough} saved`);
  const blank = season.teams.filter((t) => ![t.wins, t.losses, t.ties, t.pf, t.pa].every(Number.isFinite) || (final >= 1 && t.rank == null));
  if (blank.length) out.push(`standings incomplete for team ${blank.map((t) => t.id).join(', ')}`);
  for (const { week, games } of season.weeks) {
    if (!(week <= final)) continue;
    const had = old?.weeks?.find((w) => w.week === week)?.games.length ?? 0;
    if (!games.length) out.push(`week ${week} is final but has no games`);
    else if (games.length < had) out.push(`week ${week}: ${games.length} games, ${had} saved`);
    const points = games.flat().map((t) => t.points);
    if (points.some((x) => !Number.isFinite(x)) || (games.length && points.every((x) => x === 0))) out.push(`week ${week} is final but has no scores`); // one 0-0 game can be real: two abandoned teams
    const empty = lineups.filter((r) => r.w === week && !r.p.length).length;
    if (empty) out.push(`week ${week}: ${empty} empty lineup${empty === 1 ? '' : 's'}`);
  }
  if (old?.draft?.length > season.draft.length) out.push(`${season.draft.length} draft picks, ${old.draft.length} saved`);
  // A commissioner can undo a move or two, so only a clear drop counts.
  for (const [name, now, was] of [['trades', trades, files.trades?.[year]], ['adds and drops', moves, files.moves?.[year]]]) if (now.length < (was?.length ?? 0) * 0.9) out.push(`${now.length} ${name}, ${was.length} saved`);
  // A score the commissioner changed by hand never adds up. Once saved with --force, it doesn't hold up later weeks.
  const known = new Set(old?.weeks ? mismatches({ season: old, lineups: files.lineups?.[year] ?? [] }) : []);
  return out.concat(mismatches(got).filter((m) => !known.has(m)));
}

// A short report of what a collected season would change, plus a check that starters add up to each team's score.
export function check(files, { season, lineups, trades, moves = [] }) {
  const out = [], list = (title, lines) => { out.push(`${title}: ${lines.length ? lines.length : 'same'}`); out.push(...lines.slice(0, 10).map((l) => `  ${l}`)); if (lines.length > 10) out.push(`  … and ${lines.length - 10} more`); };
  const old = files.history.find((s) => s.year === season.year) ?? { teams: [], weeks: [] };
  const name = new Map(old.teams.map((t) => [t.id, t]));
  list('Team names', season.teams.filter((t) => name.get(t.id)?.name !== t.name).map((t) => `${t.id}: ${name.get(t.id)?.name ?? '(new)'} -> ${t.name}`));
  const score = (s) => new Map(s.weeks.flatMap((w) => w.games.flat().map((g) => [`week ${w.week}, team ${g.team}`, g.points])));
  const was = score(old), now = score(season);
  list('Scores', [...new Set([...was.keys(), ...now.keys()])].filter((k) => was.get(k) !== now.get(k)).map((k) => `${k}: ${was.get(k) ?? '-'} -> ${now.get(k) ?? '-'}`));
  const rows = new Map((files.lineups[season.year] ?? []).map((r) => [`${r.w}.${r.t}`, JSON.stringify(r.p)]));
  list('Lineups', lineups.filter((r) => rows.get(`${r.w}.${r.t}`) !== JSON.stringify(r.p)).map((r) => `week ${r.w}, team ${r.t}${rows.has(`${r.w}.${r.t}`) ? '' : ' (new)'}`));
  const sig = (t) => JSON.stringify(t);
  const had = new Set((files.trades[season.year] ?? []).map(sig)), have = new Set(trades.map(sig));
  list('Trades', [...trades.filter((t) => !had.has(sig(t))).map((t) => `new or changed: ${t.date}`), ...(files.trades[season.year] ?? []).filter((t) => !have.has(sig(t))).map((t) => `gone or changed: ${t.date}`)]);
  out.push(`Adds and drops: ${moves.length} (saved: ${(files.moves?.[season.year] ?? []).length})`);
  list('Starters not adding up to the team score', mismatches({ season, lineups }));
  return out;
}
