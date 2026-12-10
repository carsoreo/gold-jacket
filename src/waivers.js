// Waiver wire history for the Hall of Fame site.
// moves = { [year]: [{ date, team, adds: [[name, pos, 'waivers' | 'freeagents']], drops: [[name, pos]] }] }, oldest first.
// A pickup is judged by the points the player scored in that team's starting lineup from the week of the add until
// the team picked him up again; a drop by the points he then started for every other team that season, until
// anyone dropped him again.
import { lineupRows } from './players.js';
import { weekOf } from './trades.js';

const round2 = (n) => Math.round(n * 100) / 100;
const sum = (rows) => round2(rows.reduce((a, r) => a + r.points, 0));

export function waiverStats(history, lineups, moves, top = 10) {
  if (!Object.values(moves ?? {}).some((m) => m.length)) return null;
  const started = lineupRows(history, lineups).filter((r) => r.started);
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
        const again = list.slice(i + 1).find((x) => x.team === m.team && x.adds.some(([n]) => n === name))?.week ?? Infinity;
        const points = sum((byTeam[`${s.year}|${m.team}|${name}`] ?? []).filter((r) => r.week >= m.week && r.week < again));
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
