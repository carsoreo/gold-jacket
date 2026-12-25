// Manager stats for the Hall of Fame site: the luck index (schedule luck) and lineup accuracy (start/sit decisions).
import { lineupRows, positionOf } from './players.js';

const round2 = (n) => Math.round(n * 100) / 100;

// Luck: wins a manager got minus the wins his scores deserved. Each regular-season week his score is set against
// every other team's ("all-play"); beating 9 of 11 that week is worth 9/11 of a win whoever he really played.
export function luckIndex(history, top = 5) {
  const seasons = [];
  for (const s of history.seasons) {
    const rows = {};
    for (const [, games] of Object.entries(Object.groupBy(s.games.filter((g) => !g.playoff), (g) => g.week))) {
      const scores = games.flatMap((g) => [[g.a, g.b], [g.b, g.a]]);
      for (const [me, them] of scores) {
        const r = (rows[me.id] ??= { year: s.year, manager: me.manager, games: 0, wins: 0, allWins: 0, allGames: 0, expected: 0 });
        const beat = scores.reduce((a, [x]) => a + (x.id === me.id ? 0 : me.points > x.points ? 1 : me.points === x.points ? 0.5 : 0), 0);
        r.games++; r.wins += me.points > them.points ? 1 : me.points === them.points ? 0.5 : 0;
        r.allWins += beat; r.allGames += scores.length - 1;
        if (scores.length > 1) r.expected += beat / (scores.length - 1);
      }
    }
    seasons.push(...Object.values(rows));
  }
  const finish = (r) => ({ ...r, expected: round2(r.expected), luck: round2(r.wins - r.expected), allPct: r.allGames ? r.allWins / r.allGames : 0 });
  const managers = Object.values(Object.groupBy(seasons, (r) => r.manager)).map((rs) => finish(rs.reduce((a, r) => ({
    manager: r.manager, games: a.games + r.games, wins: a.wins + r.wins, allWins: a.allWins + r.allWins, allGames: a.allGames + r.allGames, expected: a.expected + r.expected,
  }), { games: 0, wins: 0, allWins: 0, allGames: 0, expected: 0 })));
  const bySeason = seasons.map(finish).toSorted((a, b) => b.luck - a.luck);
  return { managers: managers.toSorted((a, b) => b.luck - a.luck), luckiest: bySeason.slice(0, top), unluckiest: bySeason.toReversed().slice(0, top) };
}

// Which positions a lineup slot takes: Yahoo's "W/R/T" is a flex for WR, RB or TE and "Q/W/R/T" adds QB; Sleeper names its flex slots.
const LETTER = { Q: 'QB', W: 'WR', R: 'RB', T: 'TE' };
const FLEX = { FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] };
const accepts = (slot) => FLEX[slot] ?? (slot.includes('/') ? slot.split('/').map((c) => LETTER[c]) : [slot]);

// A player fits a slot that takes his position, or the one he was actually started in (Yahoo lets some play two).
const fits = (p, slot) => accepts(slot).includes(p.pos) || (p.pos === 'FLEX' && accepts(slot).length > 1) || p.slot === slot;

// The most points a roster could have scored that week. Players are taken best first, and each gets in if the slots
// can be reshuffled to make room for him; taken in that order, no other lineup can score more.
export function bestLineup(slots, players) {
  const held = slots.map(() => null);
  const place = (p, tried) => slots.some((slot, i) => {
    if (tried.has(i) || !fits(p, slot)) return false;
    tried.add(i);
    if (held[i] && !place(held[i], tried)) return false;
    held[i] = p;
    return true;
  });
  for (const p of players.toSorted((a, b) => b.points - a.points)) place(p, new Set());
  return held.filter(Boolean);
}

// Lineup accuracy: points a manager's starters scored as a share of the best lineup his roster could have set.
// Injured reserve is left out (he couldn't start). A bench player's position is where he started most, else
// `positions` ({ normalizedName: 'RB' }); one whose position isn't known can't be moved into the lineup.
export function lineupAccuracy(history, lineups, positions = {}, top = 10) {
  const bestBall = new Set(history.seasons.filter((s) => s.bestBall).map((s) => s.year)); // the platform sets those lineups
  const rows = lineupRows(history, lineups).filter((r) => r.played && r.slot !== 'IR' && !bestBall.has(r.year));
  if (!rows.length) return null;
  const posOf = positionOf(rows, positions);
  const their = {};
  for (const g of history.seasons.flatMap((s) => s.games)) { their[`${g.year}|${g.week}|${g.a.id}`] = g.b.points; their[`${g.year}|${g.week}|${g.b.id}`] = g.a.points; }
  const teams = Object.values(Object.groupBy(rows, (r) => `${r.year}|${r.week}|${r.team}`));
  // The week's lineup slots: the fullest lineup any team set, so a slot one manager left empty still counts.
  const slots = {};
  for (const g of teams) {
    const mine = g.filter((r) => r.started).map((r) => r.slot), k = `${g[0].year}|${g[0].week}`;
    if (mine.length > (slots[k]?.length ?? 0)) slots[k] = mine;
  }
  const weeks = teams.map((g) => {
    const { year, week, team, manager } = g[0];
    const actual = g.filter((r) => r.started).reduce((a, r) => a + r.points, 0);
    const picked = bestLineup(slots[`${year}|${week}`], g.map((r) => ({ ...r, pos: posOf(r.name) })));
    const best = Math.max(actual, picked.reduce((a, r) => a + r.points, 0));
    const sat = picked.filter((r) => !r.started).toSorted((a, b) => b.points - a.points)[0]; // the best player left on the bench who belonged in the lineup
    const opp = their[`${year}|${week}|${team}`];
    return { year, week, manager, actual: round2(actual), best: round2(best), left: round2(best - actual), sat: sat ? { name: sat.name, points: sat.points } : null,
      benchLoss: actual < opp && best > opp };
  });
  const managers = Object.values(Object.groupBy(weeks, (w) => w.manager)).map((ws) => {
    const actual = ws.reduce((a, w) => a + w.actual, 0), best = ws.reduce((a, w) => a + w.best, 0);
    return { manager: ws[0].manager, weeks: ws.length, pct: best ? actual / best : 0, leftPerWeek: round2((best - actual) / ws.length),
      perfect: ws.filter((w) => w.left === 0).length, benchLosses: ws.filter((w) => w.benchLoss).length };
  }).toSorted((a, b) => b.pct - a.pct);
  return { managers, worst: weeks.toSorted((a, b) => b.left - a.left).slice(0, top), benchLosses: weeks.filter((w) => w.benchLoss).toSorted((a, b) => b.left - a.left).slice(0, top) };
}
