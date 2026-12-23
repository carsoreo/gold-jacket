// Waiver wire history for the Hall of Fame site.
// moves = { [year]: [{ date, team, adds: [[name, pos, 'waivers' | 'freeagents']], drops: [[name, pos]] }] }, oldest first.
// A pickup is judged by the points the player scored in that team's starting lineup from the week of the add for as
// long as he stayed: until the team dropped him, traded him away or added him again. A drop is judged by the points he
// then started for every other team that season, until anyone dropped him again. Weeks a team had no game don't count.
import { lineupRows } from './players.js';
import { weekOf } from './trades.js';

const round2 = (n) => Math.round(n * 100) / 100;
const sum = (rows) => round2(rows.reduce((a, r) => a + r.points, 0));

export function waiverStats(history, lineups, moves, top = 10) {
  if (!Object.values(moves ?? {}).some((m) => m.length)) return null;
  const rows = lineupRows(history, lineups), started = rows.filter((r) => r.started && r.played);
  const rosters = Object.groupBy(rows, (r) => `${r.year}|${r.team}`);
  // The weeks a player stayed on a team from `week` on, read from its weekly lineups, so trades end a stay too. He may
  // be missing from the first week's lineup when he was added after it locked.
  const stay = (year, team, name, week) => {
    const lineup = Object.groupBy(rosters[`${year}|${team}`] ?? [], (r) => r.week), weeks = new Set();
    for (const w of Object.keys(lineup).map(Number).filter((w) => w >= week).toSorted((a, b) => a - b)) {
      if (lineup[w].some((r) => r.name === name)) weeks.add(w);
      else if (weeks.size || w > week) break;
    }
    return weeks;
  };
  const byTeam = Object.groupBy(started, (r) => `${r.year}|${r.team}|${r.name}`), byPlayer = Object.groupBy(started, (r) => `${r.year}|${r.name}`);
  const pickups = [], drops = [], managers = {};
  for (const s of history.seasons) {
    const byId = Object.fromEntries(s.teams.map((t) => [t.id, t]));
    const list = (moves[s.year] ?? []).map((m) => ({ ...m, week: weekOf(s.year, m.date) }));
    list.forEach((m, i) => {
      const manager = byId[m.team]?.manager ?? '?';
      const row = (managers[manager] ??= { manager, moves: 0, adds: 0, points: 0, best: null });
      row.moves++;
      for (const [name, pos] of m.adds) {
        const later = list.slice(i + 1).filter((x) => x.team === m.team);
        const again = later.find((x) => x.adds.some(([n]) => n === name))?.week ?? Infinity;
        // He still counts in the week he's dropped if he was in that week's lineup (he had already played).
        const dropped = later.find((x) => x.drops.some(([n]) => n === name))?.week ?? Infinity;
        const weeks = stay(s.year, m.team, name, m.week), end = Math.min(again, dropped + 1);
        const points = sum((byTeam[`${s.year}|${m.team}|${name}`] ?? []).filter((r) => weeks.has(r.week) && r.week < end));
        const p = { year: s.year, week: m.week, manager, name, pos, points };
        pickups.push(p); row.adds++; row.points = round2(row.points + points);
        if (points > (row.best?.points ?? 0)) row.best = { name, year: s.year, points };
      }
      for (const [name, pos] of m.drops) {
        const again = list.slice(i + 1).find((x) => x.drops.some(([n]) => n === name))?.week ?? Infinity;
        const after = (byPlayer[`${s.year}|${name}`] ?? []).filter((r) => r.week >= m.week && r.week < again && r.team !== m.team);
        if (after.length) drops.push({ year: s.year, week: m.week, manager, name, pos, points: sum(after), to: [...new Set(after.map((r) => r.manager))] });
      }
    });
  }
  const best = (rows) => rows.toSorted((a, b) => b.points - a.points).slice(0, top);
  return { managers: Object.values(managers).toSorted((a, b) => b.points - a.points), pickups: best(pickups), drops: best(drops), total: pickups.length };
}
