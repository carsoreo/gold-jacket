// Trade history for the Hall of Fame site.
// trades = { [year]: [{ date, sides: [{ team, players: [[name, pos]], picks: ['Round 4 (from X)'] }] }] }
// Each side lists what that team received. A trade is judged by what each side's players and picks are worth (see
// values.js): a player's points for the rest of the season and as a keeper after it, a pick's usual return. What a
// player gives counts wherever he plays, so trading him on doesn't take it away from the side that got him.
// Trades of only picks are listed but not graded: they often settle a deal the platform couldn't record. (Dynasty
// leagues trade picks for picks all the time, and Sleeper records every year's, so theirs are.) Nor are trades with
// waiver budget in them, which has no value in points.
// With too few drafts to value picks, only trades with players on both sides are graded, on the players alone.
// Each side of a graded trade gets a letter for how far ahead or behind it came out, against the league's usual gap.
import { lineupRows, positionOf, gradeFor } from './players.js';
import { assetValues } from './values.js';

const round2 = (n) => Math.round(n * 100) / 100;
const clean = (n) => n.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim();

// NFL week 1 kicks off the Thursday after Labor Day (the first Monday of September); fantasy weeks run Tuesday to Monday.
export function weekOf(season, date) {
  const m = /^(\w{3}) (\d+)(?: (\d{4}))?/.exec(date ?? '');
  const month = m && ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[1]);
  if (!m || month < 0) return 1;
  if (month > 0 && month < 7 && !m[3]) return 1; // February to July is before the season, unless the date has its year
  const day = Date.UTC(m[3] ? Number(m[3]) : month ? season : season + 1, month, Number(m[2])); // January is the season's tail
  const sep1 = new Date(Date.UTC(season, 8, 1)).getUTCDay();
  const laborDay = 1 + ((8 - sep1) % 7);
  const week1Tuesday = Date.UTC(season, 8, laborDay + 1);
  return Math.max(1, Math.floor((day - week1Tuesday) / (7 * 864e5)) + 1);
}

// Picks a platform can't record (Yahoo only trades the next draft's), from data/extra-picks.json:
// { "2026": [{ date: "Oct 16", picks: { "Ann": ["2028 Round 2"], "Bob": ["2028 Round 9"] } }] }, each manager with what
// he received. Adds them to the trade of that day between exactly those managers; returns the entries it couldn't place.
export function addExtraPicks(history, trades, extra = {}) {
  const missed = [];
  for (const [year, list] of Object.entries(extra)) {
    const managerOf = Object.fromEntries((history.seasons.find((s) => s.year === Number(year))?.teams ?? []).map((t) => [t.id, t.manager]));
    for (const e of list) {
      const names = Object.keys(e.picks).toSorted().join('|');
      const found = (trades[year] ?? []).filter((t) => t.date.startsWith(`${e.date},`) && t.sides.map((x) => managerOf[x.team]).toSorted().join('|') === names);
      if (found.length !== 1) { missed.push(`${year} ${e.date}`); continue; }
      for (const side of found[0].sides) side.picks = [...side.picks, ...e.picks[managerOf[side.team]]];
    }
  }
  return missed;
}

export function tradeStats(history, lineups, trades, { top = 10, positions = {}, drafts = {}, type, values } = {}) {
  if (!Object.keys(trades ?? {}).length) return null;
  const rows = lineupRows(history, lineups);
  const byKey = Object.groupBy(rows, (r) => `${r.year}|${r.team}|${r.name}`);
  const worth = assetValues(history, rows, positionOf(rows, positions), drafts, { type, values });
  const hasLineups = new Set(rows.map((r) => r.year));
  const list = [];
  for (const s of history.seasons) {
    const byId = Object.fromEntries(s.teams.map((t) => [t.id, t]));
    const byName = {}; // two teams with one name: no telling whose pick it was
    for (const t of s.teams) byName[clean(t.name)] = clean(t.name) in byName ? null : t.manager;
    for (const t of trades[s.year] ?? []) {
      // The trade week: the first week, from the week of the trade date on, that a traded player shows up on his
      // new team. Starting from the date matters when a player had been on that team before (a trade back).
      const from = weekOf(s.year, t.date);
      const firsts = t.sides.flatMap((side) => side.players.map(([n]) => Math.min(...(byKey[`${s.year}|${side.team}|${clean(n)}`] ?? []).map((r) => r.week).filter((w) => w >= from))));
      const week = Math.min(...firsts.filter(Number.isFinite), Infinity);
      const sides = t.sides.map((side, i) => {
        const sender = byId[t.sides[1 - i]?.team]?.manager;
        const players = side.players.map(([n, pos]) => {
          const v = worth.player(s.year, n, Number.isFinite(week) ? week : from);
          return { name: clean(n), pos, now: round2(v.now), later: round2(v.later), value: round2(v.now + v.later) };
        });
        // "Round 4 (from X)" is the next draft's; a year in front ("2028 Round 4") says otherwise.
        const picks = side.picks.map((label) => {
          const m = /^(?:(\d{4}) )?(Rookie )?Round (\d+)(?: \(from (.*)\))?$/.exec(label);
          const year = m && Number(m[1] ?? s.year + 1);
          const v = m && worth.pick(year, Number(m[3]), m[4] ? byName[clean(m[4])] : sender, !!m[2]);
          return { label, year, third: v?.third ?? null, spot: v?.spot ?? null, became: v?.became ?? null, value: v ? round2(v.value) : null };
        });
        return { manager: byId[side.team]?.manager ?? '?', players, picks, value: round2([...players, ...picks].reduce((a, x) => a + (x.value ?? 0), 0)) };
      });
      const listed = sides.every((x) => x.players.length || x.picks.length); // else something is missing from the record
      const graded = sides.length === 2 && listed && hasLineups.has(s.year) && sides.every((x) => x.picks.every((k) => !k.label.startsWith('$'))) && (worth.table ? type === 'dynasty' || sides.some((x) => x.players.length) : Number.isFinite(week) && sides.every((x) => x.players.length));
      list.push({ year: s.year, date: t.date, week: Number.isFinite(week) ? week : null, sides, graded, winner: null, margin: null });
    }
  }

  // Grades: a side's value over the other side's, against the average gap in this league's trades: a full gap ahead is
  // an A. (Not the standard deviation: a few stars kept for years would stretch it until most trades were a C.) Too
  // close for a better grade than C means nobody won it.
  const scored = list.filter((t) => t.graded);
  const usual = scored.reduce((a, t) => a + Math.abs(t.sides[0].value - t.sides[1].value), 0) / (scored.length || 1) || 1;
  for (const t of scored) {
    const gap = t.sides[0].value - t.sides[1].value;
    t.sides.forEach((side, i) => { side.grade = gradeFor((i ? -gap : gap) / usual); });
    if (t.sides[0].grade !== 'C') { t.winner = gap > 0 ? 0 : 1; t.margin = round2(Math.abs(gap)); }
  }

  // Per manager: trades made, record in graded trades, net value gained and a grade for his average trade.
  const managers = {};
  for (const t of list) t.sides.forEach((side, i) => {
    const m = (managers[side.manager] ??= { manager: side.manager, trades: 0, wins: 0, losses: 0, even: 0, net: 0 });
    m.trades++;
    if (!t.graded) return;
    m.scored = (m.scored ?? 0) + 1;
    if (t.winner == null) m.even++; else if (t.winner === i) m.wins++; else m.losses++;
    m.net = round2(m.net + side.value - t.sides[1 - i].value);
  });
  const partners = Object.entries(Object.groupBy(list.filter((t) => t.sides.length === 2), (t) => t.sides.map((x) => x.manager).toSorted().join(' & ')))
    .map(([pair, ts]) => ({ pair, trades: ts.length })).toSorted((a, b) => b.trades - a.trades).slice(0, 5);

  // Managers are graded against each other: value gained per graded trade, set against the league's average and spread.
  const avgs = Object.values(managers).filter((m) => m.scored).map((m) => m.net / m.scored);
  const mean = avgs.reduce((x, y) => x + y, 0) / (avgs.length || 1);
  const spread = Math.sqrt(avgs.reduce((x, y) => x + (y - mean) ** 2, 0) / (avgs.length || 1)) || 1;
  return {
    trades: list.toSorted((a, b) => b.year - a.year),
    lopsided: list.filter((t) => t.winner != null).toSorted((a, b) => b.margin - a.margin).slice(0, top),
    managers: Object.values(managers).map(({ scored: n, ...m }) => ({ ...m, grade: n ? gradeFor((m.net / n - mean) / spread) : null })).toSorted((a, b) => b.net - a.net),
    partners,
    keepers: worth.keeperLeague, valuesDate: worth.valuesDate,
    pickValues: worth.table && { ...worth.table, rounds: worth.table.rounds.map((r) => r.map(Math.round)) }, // the next draft, by round: early, mid, late
  };
}
