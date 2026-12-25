// What kind of league this is, which decides what players and draft picks are worth:
//   redraft: everyone drafts a whole new team every year
//   keeper:  each team keeps a few players into the next season
//   dynasty: teams keep everyone, and the yearly draft is for rookies
// data/league.json "type" says so outright. Without it, Sleeper's own setting decides, unless its picks are marked as
// keepers. Yahoo has no such setting: a league there with keeper marks is a keeper league, any other a redraft league.
export const TYPES = ['redraft', 'keeper', 'dynasty'];

export function leagueType(seasons, said) {
  const given = String(said ?? '').toLowerCase();
  if (TYPES.includes(given)) return given;
  const newest = seasons.at(-1);
  if (newest?.type === 'dynasty') return 'dynasty';
  return newest?.type === 'keeper' || seasons.filter((s) => s.draft?.length).slice(-2).some((s) => s.draft.some((d) => d.keeper)) ? 'keeper' : 'redraft';
}

// A dynasty league's first draft, when teams are built from everyone. The ones after it are a few rounds of rookies.
export const isStartup = (season) => season.draft.filter((d) => !d.keeper).length > season.teams.length * 10;
