// What players and draft picks are worth, from the league's own history. Everything is in one unit: points scored in a
// starting lineup above what a free agent at that position gives ("value"), so a pick can be weighed against a player.
//
// - A player is worth his value for the rest of the season, plus the seasons after it for as long as someone keeps him.
//   A keeper takes up one of a team's few keeper spots, so a later season counts only above an ordinary keeper (the
//   average last keeper on a team). Seasons still to come are estimated from how players that good have held up before.
// - A pick is worth what picks at that spot have given in this league's drafts, measured the same way. Single picks are
//   mostly luck, so it's a smooth curve through every pick made, not the one player it turned into. In a keeper league
//   only drafts with keepers count, and the curve goes by how many players are gone, kept ones included: after 50
//   keepers, round 1 starts at the 51st player. So a draft with fewer keepers has better picks.
// - A dynasty league keeps everyone, so a player is worth what he has scored since, plus today's market value of the
//   rest of his career, and a pick is worth its place in the market (dynasty-values.js). One league's few rookie drafts
//   say too little about either.
import { market, careerShare } from './dynasty-values.js';
import { isStartup } from './league-type.js';

const clean = (n) => n.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim();
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const SETTLED = 5; // weeks into a season before a kept player goes by that season alone
const MIN_PICKS = 100; // fewer drafted players than this says too little about what a pick is worth

// rules: drafts still to come that differ from the last one (league.json "drafts"), see README.
// type: the kind of league (league-type.js); left out, it's told from the keeper marks. values: the dynasty market's.
export function assetValues(history, rows, posOf, rules = {}, { type, values } = {}) {
  const weeks = {}; // year|name -> his player-weeks
  for (const r of rows) (weeks[`${r.year}|${r.name}`] ??= []).push(r);
  const byYear = Object.groupBy(rows, (r) => r.year);

  // Free-agent level: points per game of the rostered players just behind the ones who start, by position.
  const levels = {};
  for (const rs of Object.values(byYear)) {
    const players = Object.values(Object.groupBy(rs, (r) => r.name)).map((g) => {
      const games = g.filter((r) => r.points !== 0);
      return { pos: posOf(g[0].name), games: games.length, total: games.reduce((a, r) => a + r.points, 0) };
    });
    const nWeeks = new Set(rs.map((r) => r.week)).size;
    const starts = {};
    for (const r of rs) if (r.started && r.played) starts[posOf(r.name)] = (starts[posOf(r.name)] ?? 0) + 1;
    for (const [pos, n] of Object.entries(starts)) {
      const starters = Math.round(n / nWeeks);
      const next = players.filter((p) => p.pos === pos && p.games >= Math.min(4, nWeeks)).toSorted((a, b) => b.total - a.total).slice(starters, starters + Math.max(3, Math.round(starters / 2)));
      if (next.length) (levels[pos] ??= []).push(next.reduce((a, p) => a + p.total, 0) / next.reduce((a, p) => a + p.games, 0));
    }
  }
  const level = Object.fromEntries(Object.entries(levels).map(([pos, l]) => [pos, mean(l)]));
  // Never below zero: a player who gives less than a free agent can be swapped for one.
  const seasonValue = (year, name, from = 0) => Math.max(0, (weeks[`${year}|${name}`] ?? [])
    .filter((r) => r.started && r.played && r.week >= from).reduce((a, r) => a + r.points - (level[posOf(name)] ?? 0), 0));

  const dynasty = type === 'dynasty', season = Object.fromEntries(history.seasons.map((s) => [s.year, s]));
  const kept = {}; // year -> names kept into that season
  for (const s of history.seasons) kept[s.year] = new Set(dynasty ? [] : s.draft.filter((d) => d.keeper).map((d) => clean(d.player)));
  // Whether the league keeps players now. Sleeper says so. Yahoo's newest season can come without its keeper marks, so
  // one unmarked season after marked ones still counts as a keeper league, and two in a row don't.
  const drafted = history.seasons.filter((s) => s.draft.length), newest = drafted.at(-1);
  const keeperLeague = !dynasty && type !== 'redraft' && !!newest && (kept[newest.year].size > 0 || (!newest.keepersKnown && kept[drafted.at(-2)?.year]?.size > 0));

  // An ordinary keeper: the last one on each team (by the season before), and what he gave.
  const last = history.seasons.filter((s) => s.complete && byYear[s.year] && kept[s.year].size).flatMap((s) => Object.values(Object.groupBy(s.draft.filter((d) => d.keeper), (d) => d.team))
    .map((g) => g.map((d) => clean(d.player)).toSorted((a, b) => seasonValue(s.year - 1, a) - seasonValue(s.year - 1, b))[0]).map((n) => seasonValue(s.year, n)));
  const keeperLevel = mean(last);

  // Later seasons still to come, from how good he was this season: `ahead` points per point of value. Fitted on every
  // player-season with a finished season after it, and repeated because each later season has its own seasons after it.
  // One rate for every position people keep predicted held-out seasons best (by position, there are too few players).
  const past = history.seasons.filter((s) => season[s.year + 1]?.complete && byYear[s.year + 1] && kept[s.year + 1].size)
    .flatMap((s) => [...new Set((byYear[s.year] ?? []).map((r) => r.name))].map((n) => ({ pos: posOf(n), v: seasonValue(s.year, n), next: kept[s.year + 1].has(n) ? seasonValue(s.year + 1, n) : null })))
    .filter((p) => p.v > 0);
  const keepable = new Set(Object.entries(Object.groupBy(past, (p) => p.pos)).filter(([, ps]) => ps.filter((p) => p.next != null).length >= ps.length * 0.05).map(([pos]) => pos)); // nobody keeps a kicker
  const fit = past.filter((p) => keepable.has(p.pos)), square = fit.reduce((a, p) => a + p.v ** 2, 0);
  let ahead = 0;
  for (let i = 0; i < 50 && square; i++) ahead = fit.reduce((a, p) => a + (p.next == null ? 0 : p.v * (Math.max(0, p.next - keeperLevel) + ahead * p.next)), 0) / square;

  // Once next season's keepers are known, a kept player is past the risk of being let go, so he gets his own line: a
  // base plus a rate, fitted on the ones who were kept.
  const held = fit.filter((p) => p.next != null).map((p) => ({ v: p.v, later: Math.max(0, p.next - keeperLevel) + ahead * p.next }));
  const mv = mean(held.map((p) => p.v)), ml = mean(held.map((p) => p.later)), spread = held.reduce((a, p) => a + (p.v - mv) ** 2, 0);
  const rate = spread ? held.reduce((a, p) => a + (p.v - mv) * (p.later - ml), 0) / spread : 0;
  const ifKept = (v) => Math.max(0, ml + rate * (v - mv));

  // The part of a season still to be played, at a player's pace so far. A hot start cools off, and the fewer weeks behind
  // it the more: after n weeks it counts n/(n+1), close to what past seasons did.
  const playedIn = Object.fromEntries(history.seasons.map((s) => [s.year, new Set((byYear[s.year] ?? []).map((r) => r.week)).size]));
  const toCome = (year, name) => (season[year].complete || !playedIn[year] ? 0
    : (seasonValue(year, name) / (playedIn[year] + 1)) * Math.max(0, season[year].endWeek - playedIn[year]));

  // Everything after a season: finished seasons as they happened, then the estimate from the last one played.
  const later = (year, name) => {
    const next = season[year + 1], known = next && kept[year + 1].size;
    if (known && !kept[year + 1].has(name)) return 0;
    if (known && next.complete && byYear[year + 1]) return Math.max(0, seasonValue(year + 1, name) - keeperLevel) + later(year + 1, name);
    const v = seasonValue(year, name) + toCome(year, name);
    if (known) {
      // Kept, and that season isn't over (or has no lineups): what kept players like him have given, handing over to his
      // own pace during its first weeks.
      const sure = next.complete ? 0 : Math.min(1, playedIn[year + 1] / SETTLED);
      const pace = seasonValue(year + 1, name) + toCome(year + 1, name);
      return (1 - sure) * ifKept(v) + sure * (Math.max(0, pace - keeperLevel) + (keeperLeague ? ahead * pace : 0));
    }
    return keeperLeague && keepable.has(posOf(name)) ? ahead * v : 0;
  };
  // The dynasty market, in this league's points: a season's worth is what all its starters scored above free agents. In a
  // league's first season that's from its weeks so far. (The whole playoffs have about one full week's games.)
  const whole = history.seasons.filter((s) => byYear[s.year]).map((s) => ({ year: s.year, complete: s.complete, part: s.complete ? 1 : Math.min(1, playedIn[s.year] / s.playoffStart) }));
  const counted = whole.some((w) => w.complete) ? whole.filter((w) => w.complete) : whole;
  const pool = mean(counted.map(({ year, part }) => [...new Set(byYear[year].map((r) => r.name))].reduce((a, n) => a + seasonValue(year, n), 0) / part));
  const takesQB = (slot) => slot === 'QB' || slot === 'SUPER_FLEX' || (slot.includes('/') && slot.split('/').includes('Q'));
  const twoQBs = Object.values(Object.groupBy(rows.filter((r) => r.year === whole.at(-1)?.year && r.started && takesQB(r.slot)), (r) => `${r.week}|${r.team}`)).some((g) => g.length > 1);
  const today = dynasty && values && pool ? market(values, twoQBs) : null;

  const player = (year, name, from) => {
    const n = clean(name);
    if (dynasty) return { now: history.seasons.filter((s) => s.year >= year).reduce((a, s) => a + seasonValue(s.year, n, s.year === year ? from : 0), 0), later: today ? pool * today.player(n, posOf(n)) : 0 };
    return { now: seasonValue(year, n, from) + toCome(year, n), later: later(year, n) };
  };

  // Picks: a curve that falls with each pick and flattens out, least squares over every real pick in a comparable draft.
  // (A season without lineups says nothing about what its picks gave.)
  const drafts = history.seasons.filter((s) => s.complete && s.draft.length && byYear[s.year] && !!kept[s.year].size === keeperLeague);
  const made = drafts.flatMap((s) => s.draft.filter((d) => !d.keeper).map((d, i) => {
    const v = player(s.year, d.player);
    return { pick: i + 1, gone: kept[s.year].size + i + 1, value: v.now + v.later };
  }));
  // One superstar (a pick worth more than 99 in 100 others) counts only up to that mark, or he'd bend the whole curve.
  const cap = made.map((p) => p.value).toSorted((a, b) => a - b)[Math.floor(made.length * 0.99)];
  for (const p of made) p.value = Math.min(p.value, cap);
  // `k` is how fast value falls from pick to pick. The data allows a range of them, so the answer is an average over the
  // range, each weighted by how well it fits the pick numbers. The curve itself then goes by the players gone. Of the
  // versions tried, this predicted held-out drafts best and moved least from one season to the next.
  const fall = (spot, k) => {
    const e = made.map((p) => Math.exp(-p[spot] / k)), me = mean(e), mv = mean(made.map((p) => p.value));
    const top = made.reduce((a, p, i) => a + (e[i] - me) * (p.value - mv), 0) / e.reduce((a, x) => a + (x - me) ** 2, 0);
    const floor = Math.max(0, mv - top * me);
    return { k, top, floor, err: made.reduce((a, p, i) => a + (p.value - floor - top * e[i]) ** 2, 0) };
  };
  let curves = [];
  if (made.length >= MIN_PICKS) {
    const fits = Array.from({ length: 25 }, (_, i) => fall('pick', 4 * 20 ** (i / 24))).filter((c) => c.top > 0); // 4 to 80 picks
    const least = Math.min(...fits.map((c) => c.err));
    curves = fits.map((c) => ({ ...fall('gone', c.k), weight: Math.exp(-(c.err - least) / (2 * (least / made.length || 1))) })).filter((c) => c.top > 0);
  }
  const curve = dynasty ? !!today : curves.length > 0, total = curves.reduce((a, c) => a + c.weight, 0);
  const at = (gone) => dynasty ? pool * today.pick(gone) : curves.reduce((a, c) => a + c.weight * (c.floor + c.top * Math.exp(-gone / c.k)), 0) / total;

  // The shape of a draft still to come: the last one's, unless league.json says otherwise. Teams and keepers carry on to
  // the years after; extra picks (a lottery pick, say) are that year's only.
  const latest = newest ?? history.seasons.at(-1), marked = keeperLeague ? drafted.findLast((s) => kept[s.year].size) : latest;
  const shape = (year) => {
    const said = Object.keys(rules).map(Number).filter((y) => y <= year).toSorted((a, b) => a - b).map((y) => rules[y]);
    const teams = said.findLast((r) => r.teams)?.teams ?? latest.teams.length;
    const each = dynasty ? 0 : said.findLast((r) => r.keepers != null)?.keepers ?? (keeperLeague ? Math.round(kept[marked.year].size / marked.teams.length) : 0);
    return { teams, gone: teams * each, extra: rules[year]?.extraPicks ?? [] };
  };
  // Players gone when the team drafting at `order` picks. An extra first-round pick somewhere in a range counts by the
  // chance that it comes first.
  const goneAt = ({ teams, gone, extra }, round, order) => gone + (round - 1) * teams + order
    + extra.reduce((a, [lo, hi]) => a + (round > 1 ? 1 : Math.min(1, Math.max(0, (order - lo + 1) / (hi - lo + 1)))), 0);

  // Whose pick each spot was, before trades: the team that picked there most. Rounds either repeat the same order or
  // turn around every time (a snake); whichever fits the board better. Keeper rounds can run in their own order, so only
  // real picks count.
  const startups = new Set(dynasty ? drafted.filter(isStartup).map((s) => s.year) : []);
  const spots = {};
  for (const s of history.seasons) {
    const size = s.teams.length, real = s.draft.filter((d) => !d.keeper);
    if (!real.length) continue;
    if (real.every((d) => d.from != null)) { // the platform says whose each pick was
      const mine = (round, manager) => real.find((d) => d.round === round && d.from === s.teams.find((t) => t.manager === manager)?.id);
      const order = (round) => real.filter((d) => d.round === round).map((d) => d.from).join();
      spots[s.year] = { snake: order(1) !== order(2), spot: (round, manager) => mine(round, manager)?.pick ?? null };
      continue;
    }
    const orders = [false, true].map((snake) => {
      const turn = (round, pick) => (snake && round % 2 === 0 ? size + 1 - pick : pick);
      const seen = {}, slot = {}, used = new Set();
      for (const d of real) { const k = `${turn(d.round, d.pick)}|${d.manager}`; seen[k] = (seen[k] ?? 0) + 1; }
      let fits = 0;
      for (const [k, n] of Object.entries(seen).toSorted((a, b) => b[1] - a[1])) {
        const i = k.indexOf('|'), at = Number(k.slice(0, i)), manager = k.slice(i + 1);
        if (slot[manager] || used.has(at)) continue;
        slot[manager] = at; used.add(at); fits += n;
      }
      return { fits, spot: (round, manager) => (slot[manager] ? turn(round, slot[manager]) : null) };
    });
    const snake = orders[1].fits > orders[0].fits;
    spots[s.year] = { snake, spot: orders[snake ? 1 : 0].spot };
  }

  // Someone who left hands his picks to whoever took over his team: on Sleeper the manager of the same team number,
  // elsewhere the newcomer who kept most of his players.
  const current = history.seasons.at(-1);
  const heir = (manager, year) => {
    const s = season[year], prev = season[year - 1];
    const now = s ?? (year > current.year ? current : null); // that season isn't there yet: whoever has the team today
    if (now?.platform === 'sleeper' && !now.teams.some((t) => t.manager === manager)) {
      const old = history.seasons.findLast((x) => x.year < year && x.platform === 'sleeper' && x.teams.some((t) => t.manager === manager));
      return now.teams.find((t) => t.id === old?.teams.find((x) => x.manager === manager).id)?.manager ?? manager;
    }
    if (!s || !prev || s.teams.some((t) => t.manager === manager)) return manager;
    const rs = byYear[year - 1] ?? [], end = Math.max(0, ...rs.map((r) => r.week));
    const had = new Set(rs.filter((r) => r.manager === manager && r.week === end).map((r) => r.name));
    const count = (m) => s.draft.filter((d) => d.keeper && d.manager === m && had.has(clean(d.player))).length;
    const [best] = s.teams.map((t) => t.manager).filter((m) => !prev.teams.some((t) => t.manager === m)).toSorted((a, b) => count(b) - count(a));
    return best && count(best) ? best : manager;
  };

  // A pick by draft year, round and whose it was. Once that draft has happened its exact spot is known. For the next
  // draft it's early, mid or late by the standings, worst first. Further out nobody knows, so it counts as the middle of
  // the round.
  const MIDDLE = { early: 0.15, mid: 0.5, late: 0.85 };
  const upcoming = (year, round, third) => { const d = shape(year); return at(goneAt(d, round, MIDDLE[third] * d.teams + 0.5)); };
  // rookies: a pick in the rookie draft of a dynasty's first year, held apart from the startup.
  const pick = (year, round, original, rookies = false) => {
    if (!curve) return null;
    const s = season[year], prev = season[year - 1], manager = heir(original, year);
    if (rookies && s?.rookieDraft) {
      const team = s.teams.find((t) => t.manager === manager)?.id, i = s.rookieDraft.findIndex((d) => d.round === round && d.from === team), d = s.rookieDraft[i];
      return { third: null, spot: d ? `${round}.${String(d.pick).padStart(2, '0')}` : null, became: d ? clean(d.player) : null, value: at(d ? i + 1 : goneAt(shape(year), round, s.teams.length / 2)) };
    }
    const slot = spots[year]?.spot(round, manager);
    if (slot) {
      const real = s.draft.filter((d) => !d.keeper), i = real.findIndex((d) => d.round === round && d.pick === slot);
      return { third: null, spot: `${round}.${String(slot).padStart(2, '0')}`, became: i < 0 ? null : clean(real[i].player),
        value: startups.has(year) ? pool * careerShare(i < 0 ? (round - 1) * s.teams.length + slot : i + 1) : at(kept[year].size + (i < 0 ? (round - 1) * s.teams.length + slot : i + 1)) };
    }
    let third = null;
    if (!s?.draft.length && prev?.games.length) {
      const order = prev.teams.toSorted((a, b) => b.rank - a.rank).findIndex((t) => t.manager === manager), { teams } = shape(year);
      const snake = spots[history.seasons.findLast((x) => x.year < year && spots[x.year] && !startups.has(x.year))?.year]?.snake; // as the last draft ran
      const at = snake && round % 2 === 0 ? teams - order : order + 1;
      if (order >= 0) third = at <= Math.round(teams * 0.3) ? 'early' : at > Math.round(teams * 0.7) ? 'late' : 'mid';
    }
    return { third, spot: null, became: null, value: upcoming(year, round, third ?? 'mid') };
  };
  // A new season can be there for months before its draft.
  const next = current.draft.length || current.games.length ? current.year + 1 : current.year;
  const rounds = dynasty ? Math.max(0, ...drafted.filter((s) => !startups.has(s.year)).flatMap((s) => s.draft.map((d) => d.round))) || 4
    : Math.max(0, ...drafts.flatMap((s) => s.draft.filter((d) => !d.keeper).map((d) => d.round)));
  const table = curve ? { year: next, kept: shape(next).gone, rounds: Array.from({ length: rounds }, (_, i) => Object.keys(MIDDLE).map((t) => upcoming(next, i + 1, t))) } : null;
  // What the player taken with a draft's nth pick is usually worth, in a dynasty league.
  const price = (year, overall) => (startups.has(year) ? pool * careerShare(overall) : at(overall));
  return { player, pick, table, keeperLeague, price: today && price, valuesDate: today?.date ?? null };
}
