// What players and draft picks are worth, from the league's own history. Everything is in one unit: points scored in a
// starting lineup above what a free agent at that position gives ("value"), so a pick can be weighed against a player.
//
// - A player is worth his value for the rest of the season, plus the seasons after it for as long as someone keeps him.
//   A keeper takes up one of a team's few keeper spots, so a later season counts only above an ordinary keeper (the
//   average last keeper on a team). Seasons still to come are estimated from how players that good have held up before.
// - A pick is worth what picks at that spot have given in this league's drafts, measured the same way. Single picks are
//   mostly luck, so it's a smooth curve through every pick made, not the one player it turned into. In a keeper league
//   only drafts with keepers count: the best players are kept, so round 1 there starts around the 51st player.

const clean = (n) => n.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim();
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const MIN_PICKS = 100; // fewer drafted players than this says too little about what a pick is worth

export function assetValues(history, rows, posOf) {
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

  const season = Object.fromEntries(history.seasons.map((s) => [s.year, s]));
  const kept = {}; // year -> names kept into that season
  for (const s of history.seasons) kept[s.year] = new Set(s.draft.filter((d) => d.keeper).map((d) => clean(d.player)));
  const keeperLeague = history.seasons.some((s) => kept[s.year].size);

  // An ordinary keeper: the last one on each team (by the season before), and what he gave.
  const last = history.seasons.filter((s) => s.complete && kept[s.year].size).flatMap((s) => Object.values(Object.groupBy(s.draft.filter((d) => d.keeper), (d) => d.team))
    .map((g) => g.map((d) => clean(d.player)).toSorted((a, b) => seasonValue(s.year - 1, a) - seasonValue(s.year - 1, b))[0]).map((n) => seasonValue(s.year, n)));
  const keeperLevel = mean(last);

  // Later seasons still to come, from how good he was this season: `ahead` points per point of value. Fitted on every
  // player-season with a finished season after it, and repeated because each later season has its own seasons after it.
  // One rate for every position people keep predicted held-out seasons best (by position, there are too few players).
  const past = history.seasons.filter((s) => season[s.year + 1]?.complete && kept[s.year + 1].size)
    .flatMap((s) => [...new Set((byYear[s.year] ?? []).map((r) => r.name))].map((n) => ({ pos: posOf(n), v: seasonValue(s.year, n), next: kept[s.year + 1].has(n) ? seasonValue(s.year + 1, n) : null })))
    .filter((p) => p.v > 0);
  const keepable = new Set(Object.entries(Object.groupBy(past, (p) => p.pos)).filter(([, ps]) => ps.filter((p) => p.next != null).length >= ps.length * 0.05).map(([pos]) => pos)); // nobody keeps a kicker
  const fit = past.filter((p) => keepable.has(p.pos)), square = fit.reduce((a, p) => a + p.v ** 2, 0);
  let ahead = 0;
  for (let i = 0; i < 50 && square; i++) ahead = fit.reduce((a, p) => a + (p.next == null ? 0 : p.v * (Math.max(0, p.next - keeperLevel) + ahead * p.next)), 0) / square;

  // Everything after a season: finished seasons as they happened, then the estimate from the last finished one.
  const later = (year, name) => {
    const s = season[year], next = season[year + 1];
    if (next && kept[year + 1].size && !kept[year + 1].has(name)) return 0;
    if (next?.complete && kept[year + 1].size) return Math.max(0, seasonValue(year + 1, name) - keeperLevel) + later(year + 1, name);
    const played = new Set((byYear[year] ?? []).map((r) => r.week)).size;
    if (!keepable.has(posOf(name))) return 0;
    // A season under way counts at its pace so far.
    return ahead * seasonValue(year, name) * (s?.complete || !played ? 1 : Math.max(1, ((s?.playoffStart ?? 15) + 2) / played));
  };
  const player = (year, name, from) => {
    const now = seasonValue(year, clean(name), from);
    return { now, later: keeperLeague ? later(year, clean(name)) : 0 };
  };

  // Picks: a curve that falls with each pick and flattens out, least squares over every real pick in a comparable draft.
  const drafts = history.seasons.filter((s) => s.complete && s.draft.length && !!kept[s.year].size === !!kept[history.seasons.at(-1).year].size);
  const made = drafts.flatMap((s) => s.draft.filter((d) => !d.keeper).map((d) => {
    const v = player(s.year, d.player);
    return { spot: (d.round - 1) * s.teams.length + d.pick, value: v.now + v.later };
  }));
  let curve = null;
  if (made.length >= MIN_PICKS) {
    for (let k = 4; k <= 80; k++) {
      const e = made.map((p) => Math.exp(-p.spot / k)), me = mean(e), mv = mean(made.map((p) => p.value));
      const top = made.reduce((a, p, i) => a + (e[i] - me) * (p.value - mv), 0) / e.reduce((a, x) => a + (x - me) ** 2, 0);
      const floor = Math.max(0, mv - top * me);
      const err = made.reduce((a, p, i) => a + (p.value - floor - top * e[i]) ** 2, 0);
      if (top > 0 && (!curve || err < curve.err)) curve = { top, k, floor, err };
    }
  }
  const at = (spot) => curve.floor + curve.top * Math.exp(-spot / curve.k);

  // Whose pick each spot was, before trades: the team that picked there most. Rounds either repeat the same order or
  // turn around every time (a snake); whichever fits the board better. Keeper rounds can run in their own order, so only
  // real picks count.
  const spots = {};
  for (const s of history.seasons) {
    const size = s.teams.length, real = s.draft.filter((d) => !d.keeper);
    if (!real.length) continue;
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
    spots[s.year] = orders[1].fits > orders[0].fits ? orders[1].spot : orders[0].spot;
  }

  // Someone who left hands his picks to whoever took over his team: the newcomer who kept most of his players.
  const heir = (manager, year) => {
    const s = season[year], prev = season[year - 1];
    if (!s || !prev || s.teams.some((t) => t.manager === manager)) return manager;
    const rs = byYear[year - 1] ?? [], end = Math.max(0, ...rs.map((r) => r.week));
    const had = new Set(rs.filter((r) => r.manager === manager && r.week === end).map((r) => r.name));
    const count = (m) => s.draft.filter((d) => d.keeper && d.manager === m && had.has(clean(d.player))).length;
    const [best] = s.teams.map((t) => t.manager).filter((m) => !prev.teams.some((t) => t.manager === m)).toSorted((a, b) => count(b) - count(a));
    return best && count(best) ? best : manager;
  };

  // A pick by draft year, round and whose it was. Once that draft has happened its spot is known. For the next draft it
  // follows the standings, worst first. Further out nobody knows, so it counts as the middle of the round.
  const pick = (year, round, original) => {
    if (!curve) return null;
    const manager = heir(original, year);
    const s = season[year], prev = season[year - 1], teams = (s ?? prev ?? history.seasons.at(-1)).teams;
    let slot = spots[year]?.(round, manager) ?? null;
    if (slot == null && !s?.draft.length && prev?.games.length) {
      const order = prev.teams.toSorted((a, b) => b.rank - a.rank).findIndex((t) => t.manager === manager);
      if (order >= 0) slot = order + 1;
    }
    const third = slot == null ? null : slot <= Math.round(teams.length * 0.3) ? 'early' : slot > Math.round(teams.length * 0.7) ? 'late' : 'mid';
    const middle = { early: 0.15, mid: 0.5, late: 0.85 }[third ?? 'mid'] * teams.length + 0.5;
    const drafted = spots[year] && slot != null ? s.draft.find((d) => d.round === round && d.pick === slot && !d.keeper) : null;
    return { third, value: at((round - 1) * teams.length + middle), became: drafted ? clean(drafted.player) : null };
  };
  const rounds = Math.max(0, ...drafts.flatMap((s) => s.draft.filter((d) => !d.keeper).map((d) => d.round)));
  const size = history.seasons.at(-1)?.teams.length ?? 10;
  const table = curve ? Array.from({ length: rounds }, (_, i) => [0.15, 0.5, 0.85].map((x) => at(i * size + x * size + 0.5))) : null;
  return { player, pick, table, keeperLeague };
}
