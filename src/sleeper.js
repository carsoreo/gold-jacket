// Converts Sleeper's public API data into the same shapes the Yahoo collectors save, so the site treats both alike.
// Inputs are the API responses for one season: league, users, rosters, matchups by week, winners_bracket,
// draft picks and transactions by week, plus Sleeper's player list ({ id: { full_name, last_name, position } }).

const DEF_NAME = (p) => p?.last_name; // Sleeper defenses are "New England Patriots"; Yahoo calls them "Patriots"
export const playerName = (players, id) => {
  const p = players[id];
  if (!p) return String(id);
  return p.position === 'DEF' ? DEF_NAME(p) ?? String(id) : p.full_name ?? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim();
};
const num = (whole, dec) => Math.round(((whole ?? 0) + (dec ?? 0) / 100) * 100) / 100;

// The season's last week: playoffs start at playoff_week_start and take one week per bracket round, unless the league
// plays a two-week championship (playoff_round_type 1) or two weeks in every round (2). The NFL season ends in week 18.
export const lastWeek = (league) => {
  const { playoff_week_start: start = 15, playoff_teams: teams = 2, playoff_round_type: type = 0 } = league.settings ?? {};
  const rounds = Math.ceil(Math.log2(Math.max(2, teams || 2)));
  return Math.min(18, (start || 15) + (type === 2 ? rounds * 2 : type === 1 ? rounds + 1 : rounds) - 1);
};

const TYPE = { 0: 'redraft', 1: 'keeper', 2: 'dynasty' };

// Final finish: placement games in the winners bracket set the top spots (p=1 is the final, p=3 third place...);
// everyone else follows in regular-season order.
function finishes(rosters, bracket, complete) {
  const standing = rosters.toSorted((a, b) => (b.settings?.wins ?? 0) - (a.settings?.wins ?? 0) || num(b.settings?.fpts, b.settings?.fpts_decimal) - num(a.settings?.fpts, a.settings?.fpts_decimal))
    .map((r) => r.roster_id);
  const placed = [];
  if (complete) for (const g of (bracket ?? []).filter((x) => x.p && x.w && x.l).toSorted((a, b) => a.p - b.p)) placed.push([g.p, g.w], [g.p + 1, g.l]);
  const rank = Object.fromEntries(placed.map(([p, rid]) => [rid, p]));
  let next = Math.max(0, ...placed.map(([p]) => p)) + 1;
  for (const rid of standing) rank[rid] ??= next++;
  return rank;
}

// One draft's picks in order. draft: the draft itself, whose slot_to_roster_id says whose pick each spot was before any
// trade. An auction has no order that means anything, so its players go by price.
function board({ picks, draft }, size, players) {
  const auction = draft?.type === 'auction', cost = (p) => Number(p.metadata?.amount) || 0, owner = auction ? null : draft?.slot_to_roster_id;
  const teams = draft?.settings?.teams || size;
  return (picks ?? []).toSorted((a, b) => (auction ? cost(b) - cost(a) : 0) || a.pick_no - b.pick_no).map((p, i) => ({
    round: auction ? Math.floor(i / teams) + 1 : p.round, pick: ((auction ? i : p.pick_no - 1) % teams) + 1, player: playerName(players, p.player_id), team: p.roster_id, keeper: !!p.is_keeper,
    ...(owner?.[p.draft_slot] ? { from: owner[p.draft_slot] } : {}), ...(auction ? { cost: cost(p) } : {}), // from: the team whose pick it was
  }));
}

// rookies: the { picks, draft } of a rookie draft held apart from a dynasty's startup in the same year.
export function toSeason({ league, users, rosters, matchups, bracket, picks, draft, rookies, complete }, players) {
  const user = Object.fromEntries(users.map((u) => [u.user_id, u]));
  const rank = finishes(rosters, bracket, complete);
  const teams = rosters.map((r) => {
    const u = user[r.owner_id];
    return {
      id: r.roster_id,
      name: u?.metadata?.team_name || u?.display_name || `Team ${r.roster_id}`,
      manager: u?.display_name ?? `Team ${r.roster_id}`,
      rank: rank[r.roster_id],
      wins: r.settings?.wins ?? 0, losses: r.settings?.losses ?? 0, ties: r.settings?.ties ?? 0,
      pf: num(r.settings?.fpts, r.settings?.fpts_decimal), pa: num(r.settings?.fpts_against, r.settings?.fpts_against_decimal),
    };
  });
  const weeks = [];
  for (let w = 1; w <= lastWeek(league); w++) {
    const games = Object.values(Object.groupBy((matchups[w] ?? []).filter((m) => m.matchup_id), (m) => m.matchup_id))
      .filter((g) => g.length === 2)
      .map((g) => g.map((m) => ({ team: m.roster_id, points: m.custom_points ?? m.points ?? 0 })));
    weeks.push({ week: w, games });
  }
  return {
    year: Number(league.season), leagueId: league.league_id, leagueName: league.name?.trim(), platform: 'sleeper', type: TYPE[league.settings?.type], keepersKnown: true, teams, weeks,
    ...(league.settings?.best_ball ? { bestBall: true } : {}), ...(league.settings?.league_average_match ? { median: true } : {}),
    playoffStart: league.settings?.playoff_week_start, playoffTeams: league.settings?.playoff_teams,
    finalThrough: league.settings?.last_scored_leg, // the last week Sleeper has finished scoring
    draft: board({ picks, draft }, rosters.length, players), ...(draft?.type === 'auction' ? { auction: true } : {}),
    ...(rookies ? { rookieDraft: board(rookies, rosters.length, players) } : {}),
  };
}

// Weekly lineups in the Yahoo collector's shape: [{ w, t, p: [[playerId, name, slot, points]] }].
export function toLineups({ league, matchups }, players) {
  const slots = (league.roster_positions ?? []).filter((s) => s !== 'BN' && s !== 'IR');
  const out = [];
  for (const [w, ms] of Object.entries(matchups)) for (const m of ms) {
    if (!m.players?.length) continue;
    const starters = (m.starters ?? []);
    const reserve = new Set(m.reserve ?? []);
    const p = [];
    starters.forEach((id, i) => { if (id && id !== '0') p.push([id, playerName(players, id), slots[i] ?? 'FLEX', m.players_points?.[id] ?? 0]); });
    for (const id of m.players) if (!starters.includes(id)) p.push([id, playerName(players, id), reserve.has(id) ? 'IR' : 'BN', m.players_points?.[id] ?? 0]);
    out.push({ w: Number(w), t: m.roster_id, p });
  }
  return out;
}

const YEAR = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/New_York' });
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });

// When something happened, as Yahoo writes it. Without a year, January is the season's tail and every other month is in the
// season's own year (see weekOf). Any other time says its year: after the season in its old league ("Mar 3 2028, 9:00 am"),
// or before it in the new one, which Sleeper opens in December ("Jan 20 2027, 9:00 am").
function dateOf(ms, league) {
  const d = new Date(ms), text = DATE.format(d).replace(' AM', ' am').replace(' PM', ' pm');
  const year = Number(YEAR.format(d)), season = Number(league?.season);
  return season && year !== (text.startsWith('Jan ') ? season + 1 : season) ? text.replace(',', ` ${year},`) : text;
}

// Adds and drops in the Yahoo collector's shape, oldest first: [{ date, team, adds: [[name, pos, 'waivers' | 'freeagents']],
// drops: [[name, pos]] }]. Moves from before the season's draft don't count, since everyone they let go was drafted again.
// A dynasty's rookie draft starts nothing over, so there they do.
export function toMoves({ league, transactions, draft }, players) {
  const rookies = league.settings?.type === 2 && (draft?.settings?.rounds ?? 0) <= 10, since = rookies ? 0 : draft?.last_picked ?? 0;
  const named = (ids, rid) => Object.entries(ids ?? {}).filter(([, r]) => r === rid).map(([id]) => [playerName(players, id), players[id]?.position ?? null]);
  return Object.values(transactions).flat()
    .filter((t) => (t.type === 'waiver' || t.type === 'free_agent') && t.status === 'complete' && (t.status_updated ?? t.created) >= since)
    .toSorted((a, b) => (a.status_updated ?? a.created) - (b.status_updated ?? b.created))
    .flatMap((t) => t.roster_ids.map((rid) => ({
      date: dateOf(t.status_updated ?? t.created, league), team: rid,
      adds: named(t.adds, rid).map((a) => [...a, t.type === 'waiver' ? 'waivers' : 'freeagents']), drops: named(t.drops, rid),
    })));
}

// Trades in the Yahoo collector's shape: [{ date, sides: [{ team, players: [[name, pos]], picks: ['Round 2 (from X)'] }] }].
// Waiver budget that changed hands is listed with the picks ("$20 of waiver budget").
// split: when a dynasty's startup ended, if its rookies had a draft of their own that year. From then on that year's picks
// are rookie picks ("2027 Rookie Round 2").
export function toTrades({ league, rosters, users, transactions, split }, players) {
  const user = Object.fromEntries(users.map((u) => [u.user_id, u]));
  const teamName = (rid) => { const r = rosters.find((x) => x.roster_id === rid); const u = user[r?.owner_id]; return u?.metadata?.team_name || u?.display_name || `Team ${rid}`; };
  return Object.values(transactions).flat()
    .filter((t) => t.type === 'trade' && t.status === 'complete')
    .toSorted((a, b) => b.status_updated - a.status_updated)
    .map((t) => ({
      date: dateOf(t.status_updated ?? t.created, league),
      sides: t.roster_ids.map((rid) => ({
        team: rid,
        players: Object.entries(t.adds ?? {}).filter(([, r]) => r === rid).map(([id]) => [playerName(players, id), players[id]?.position ?? null]),
        // A pick without "(from …)" was the sender's own.
        picks: [...(t.draft_picks ?? []).filter((d) => d.owner_id === rid)
          .map((d) => `${d.season} ${split && d.season === league.season && (t.status_updated ?? t.created) >= split ? 'Rookie ' : ''}Round ${d.round}${t.roster_ids.length > 2 || d.roster_id !== (d.previous_owner_id ?? t.roster_ids.find((r) => r !== rid)) ? ` (from ${teamName(d.roster_id)})` : ''}`),
        ...(t.waiver_budget ?? []).filter((b) => b.receiver === rid && b.amount).map((b) => `$${b.amount} of waiver budget`)],
      })),
    }));
}
