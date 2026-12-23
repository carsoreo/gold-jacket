// The championship bracket of a finished season, worked out backwards from the final standings: the final is the
// last playoff week's game between 1st and 2nd, and each earlier round is the game each side won to get there.
// Returns { rounds: [[{ week, sides: [{ manager, points, won }] }]], third } with rounds in playing order, or null when
// any step doesn't check out (a two-week round, say), so a bracket is never guessed. A side with no game that week had
// a bye: its slot is { bye: manager }.
export function bracket(season) {
  if (!season.complete) return null;
  const games = season.games.filter((g) => g.week >= season.playoffStart);
  const last = Math.max(0, ...games.map((g) => g.week));
  const rank = Object.fromEntries(season.teams.map((t) => [t.manager, t.rank]));
  const played = (week, manager) => games.filter((g) => g.week === week && (g.a.manager === manager || g.b.manager === manager));
  const slot = (g, first) => {
    const sides = [g.a, g.b].map((x, i) => ({ manager: x.manager, points: x.points, won: x.points > [g.b, g.a][i].points }));
    return { week: g.week, sides: sides[0].manager === first ? sides : sides.toReversed() };
  };
  const between = (x, y) => games.find((g) => g.week === last && [rank[g.a.manager], rank[g.b.manager]].toSorted((a, b) => a - b).join() === `${x},${y}`);

  const final = between(1, 2);
  if (!final) return null;
  const champion = season.teams.find((t) => t.rank === 1).manager;
  const rounds = [[slot(final, champion)]];
  if (!rounds[0][0].sides[0].won) return null;

  for (let week = last - 1; week >= season.playoffStart; week--) {
    const next = [], seen = new Set();
    for (const s of rounds[0]) for (const manager of s.bye ? [s.bye] : s.sides.map((x) => x.manager)) {
      const g = played(week, manager);
      if (g.length > 1 || seen.has(manager)) return null;
      if (!g.length) { next.push({ week, bye: manager }); seen.add(manager); continue; }
      const m = slot(g[0], manager);
      if (!m.sides[0].won || m.sides.some((x) => seen.has(x.manager))) return null; // they had to win to go through
      m.sides.forEach((x) => seen.add(x.manager));
      next.push(m);
    }
    // Everyone resting means the round before wasn't part of the bracket.
    if (next.every((s) => s.bye)) break;
    rounds.unshift(next);
  }
  // Byes only happen in the opening round.
  if (rounds.length < 2 || rounds.slice(1).some((r) => r.some((s) => s.bye))) return null;
  const third = between(3, 4);
  const beaten = rounds.at(-2).map((s) => s.sides[1].manager); // 3rd place is played by the two beaten semi-finalists
  const m = third && slot(third, season.teams.find((t) => t.rank === 3).manager);
  return { rounds, third: m && m.sides[0].won && m.sides.every((x) => beaten.includes(x.manager)) ? m : null };
}
