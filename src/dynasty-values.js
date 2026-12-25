// What dynasty players and rookie picks are worth today, from DynastyProcess's open data (weekly expert rankings):
// https://github.com/dynastyprocess/data. The build downloads it for dynasty leagues only and keeps a copy in
// data/dynasty-values.json: { date, players: [[name, pos, rank, rank with two QBs]], picks: [[rank, rank with two QBs]] }.
// A rookie pick's rank is where it falls among the players; picks[0] is 1.01, picks[12] is 2.01 (12 teams).
import fs from 'node:fs';
import { nameOnly } from './players.js';

export const VALUES = 'data/dynasty-values.json';
const SOURCE = 'https://raw.githubusercontent.com/dynastyprocess/data/master/files/';

// From a rank to points above a free agent, for the rest of a career. Checked against every ranked player from 2020 to
// 2026: the top 320 went on to give about 5.5 seasons' worth of everything a league's starters score above free agents,
// and it falls with rank along this curve (one QB or two).
const SEASONS_AHEAD = 5.5, RANKED = 320;
const fall = (rank) => Math.exp(-0.09 * rank ** 0.7);
const all = Array.from({ length: RANKED }, (_, i) => fall(i + 1)).reduce((a, b) => a + b);
export const careerShare = (rank) => (SEASONS_AHEAD * fall(rank)) / all; // in seasons of the league's points

const csv = (text) => {
  const [head, ...rows] = text.trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};

export function parseValues(players, picks) {
  const both = (r) => [Number(r.ecr_1qb), Number(r.ecr_2qb)], usable = (x) => x.every((n) => n > 0);
  const list = csv(players), out = list.map((r) => [r.player, r.pos, ...both(r)]).filter(([name, , ...ranks]) => name && usable(ranks));
  // The next rookie draft, pick by pick ("2027 Pick 1.01"), in order.
  const spots = csv(picks).map((r) => ({ at: /^(\d{4}) Pick (\d+)\.(\d+)$/.exec(r.player), ranks: both(r) })).filter((p) => p.at && usable(p.ranks));
  const year = Math.min(...spots.map((p) => Number(p.at[1])));
  const next = spots.filter((p) => Number(p.at[1]) === year).toSorted((a, b) => a.at[2] - b.at[2] || a.at[3] - b.at[3]).map((p) => p.ranks);
  if (out.length < 200 || next.length < 24) throw new Error('the file looks different than expected');
  return { date: list[0].scrape_date, players: out, picks: next };
}

export async function dynastyValues() {
  if (!fs.existsSync(VALUES) || Date.now() - fs.statSync(VALUES).mtimeMs > 6 * 864e5) {
    try {
      const files = await Promise.all(['values-players.csv', 'values-picks.csv'].map(async (f) => {
        const res = await fetch(SOURCE + f, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      }));
      fs.writeFileSync(`${VALUES}.new`, JSON.stringify(parseValues(...files)));
      fs.renameSync(`${VALUES}.new`, VALUES);
    } catch (err) {
      console.warn(`Couldn't refresh the dynasty values (${err.message}); ${fs.existsSync(VALUES) ? 'using the last ones.' : 'draft picks and draft grades are left out.'}`);
    }
  }
  return fs.existsSync(VALUES) ? JSON.parse(fs.readFileSync(VALUES, 'utf8')) : null;
}

// Looks up ranks, for a league that starts one QB or two. A pick between two spots (3.5) is in between; past the last
// one listed it's worth what that one is.
export function market({ date, players, picks }, twoQBs) {
  const col = twoQBs ? 1 : 0, byName = {};
  for (const [name, pos, ...ranks] of players) for (const k of [`${nameOnly(name)}|${pos}`, nameOnly(name)]) byName[k] = Math.min(byName[k] ?? Infinity, ranks[col]);
  return {
    date,
    player: (name, pos) => { const rank = byName[`${nameOnly(name)}|${pos}`] ?? byName[nameOnly(name)]; return rank ? careerShare(rank) : 0; },
    pick: (overall) => {
      const i = Math.min(picks.length, Math.max(1, overall)) - 1, lo = Math.floor(i), hi = Math.ceil(i);
      return careerShare(picks[lo][col] + (picks[hi][col] - picks[lo][col]) * (i - lo));
    },
  };
}
