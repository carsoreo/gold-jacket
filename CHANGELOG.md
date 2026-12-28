# Changelog

Versions follow [semantic versioning](https://semver.org).

## Unreleased

- A new season without a finished game yet says so instead of "Live", and the Seasons tab keeps opening on the season before it. The Drafts tab does the same until the new season has drafted.
- Sleeper: a trade or pickup in the December or January before a season counts from its first week. It used to count as one from the season's last weeks, so what the players then scored was left out.
- Windows high contrast mode shows the open tab, the sorted column, the yard lines and the highlighted values.
- Long names no longer run off the page: a long word in the league's name on a wide screen, and long manager and team names on a phone. On the champions strip and in the rivalry tables they break between words, not inside them.
- Moving by keyboard, the season and record menus and the Copy link buttons no longer hide under the tab rail.
- On a wide screen the last record list runs in two columns instead of leaving half its row empty.
- A league without a finished game says "Nothing here yet" under each record, instead of empty headings and a highlighted .000.

## 3.0.0 (2026-12-25)

- Redraft and dynasty leagues work as well as keeper leagues. Sleeper says which kind a league is; `type` in `data/league.json` sets it by hand.
- Dynasty trades are graded on all a player has scored since, plus today's market value of the rest of his career, from DynastyProcess's open data. Rookie picks go by the same market, and trades of picks for picks are graded. Startup and rookie drafts are graded apart, on careers instead of one season.
- Redraft pages no longer mention keepers, and leagues that don't trade picks don't get a table of what picks are worth.
- The Waivers tab works for Sleeper leagues.
- `npm run sleeper` takes any season's league ID, finds newer seasons as well as older ones, and needs no ID after the first time. It retries when Sleeper is busy, and swaps its files in whole.
- Sleeper picks go by the team they came from, as Sleeper records it, so a traded pick's spot is exact, also after a team changes hands. Waiver budget in a trade is listed.
- Two-week playoff rounds, best ball and median games on Sleeper are handled.
- `scripts/refresh.sh` works for Sleeper leagues.
- The league's name comes from Sleeper when `data/league.json` doesn't give one.
- **Changed:** Yahoo league numbers go in `data/league.json` (`yahoo.seasons`) instead of `scripts/yahoo.js`, so updates don't overwrite them.
- Mistakes in a settings file, a league ID or a command get a one-sentence explanation instead of a stack trace.
- The Sleeper collector never loses saved seasons: it saves nothing when Sleeper sends less than before or the ID is another league's (`--force` saves anyway), and keeps seasons Sleeper has deleted.
- Sleeper auctions are listed and graded by price.
- A long manager name no longer breaks a trade's total over two lines.

## 2.6.0 (2026-12-23)

- Trades are graded on draft picks and keeper value as well as this season's points. A pick is worth what picks at that spot have given in the league's own drafts; a player also counts for each later season someone keeps him. Many trades change grade or winner, and trades of a player for picks are now graded.
- Close trades have no winner: a C on both sides counts as even in the trade records.
- Picks in the next draft are early, mid or late by the standings. A pick that has been used shows its place in the draft (1.03) and the player it became. A new table shows what a pick in each round is worth.
- `data/extra-picks.json` adds traded picks the platform couldn't record, such as Yahoo picks more than a year out.
- `drafts` in `data/league.json` describes a coming draft with a different number of teams or keepers, or extra picks. Fewer keepers make picks worth more.
- Tables no longer show a needless vertical scrollbar.

## 2.5.0 (2026-12-23)

- `npm run yahoo` doesn't save a season that looks wrong: less than is already saved (teams, games, picks, trades, moves, final weeks), a final week without scores, incomplete standings, or starters that don't add up to the score. It lists what is off and exits with an error; `--force` saves anyway.
- The data files and the page are swapped in whole, so a crash or a full disk can't leave half of one. A broken download of Sleeper's player list no longer replaces the good one.
- `scripts/refresh.sh` keeps a dated copy of the Yahoo files in `data/backup/` before collecting.

## 2.4.0 (2026-12-23)

- Every view has its own link: a season, a season's trades, a head-to-head pair, a draft, one manager's draft, or a single record list. Copy link buttons sit beside them, and old links like `#rivals` still work.
- Back and Forward step through tabs and choices, and return to where you were on the page.
- Seasons show the playoff bracket, worked out from the final standings and left out when the results don't add up to one.
- Head to head adds average scores, the biggest win and the current run.
- Links pasted into chats show a title and description, and a picture once the site's address is set (`url` in `data/league.json`, or `SITE_URL`). The page also has a tab icon and a home-screen icon.
- The fonts are inside the page instead of coming from Google, and a content security policy lets it load nothing from other servers and run only its own script.
- A team or league name containing `$'`, `$&` or `$$` no longer corrupts the page.
- Phones: trades are readable blocks instead of a wide table, standings fit the screen, long lists show five with a button for the rest, and chevrons mark tabs and tables that scroll sideways.
- Desktop: the draft board shows every pick, and the head to head puts the score beside its games.
- Tables show the column they are sorted by from the start, and the first press on a column where lower is better sorts lowest first.
- New animations: chalk lines paint in, numbers count up, rows glide when a table is sorted, tabs slide the way you move. Reduced motion turns the movement off.
- Keyboard and screen readers: arrow keys move between tabs, there is a skip link, and sort changes are announced.
- The footer says which week the data runs through, and the luck note uses the league's own number of teams.
- **Corrected numbers:**
  - Trade and waiver points no longer count weeks when the team had no game, such as a playoff bye. A few trades change winner.
  - A pickup's points stop when the team drops or trades the player away. Before, a later return by trade was credited to the old pickup.
  - Manager efficiency finds the true best lineup when a player fits two slots.
  - Best regular seasons rank by win percentage, so a 10-3 season is above a 10-4 one.
  - A season is only finished once its last playoff week is final. Before, rebuilding during the championship game could crown a champion early.
- The page loads faster and nothing moves while it loads: each tab is drawn when first opened.

## 2.3.0 (2026-12-10)

- `npm run yahoo` collects Yahoo seasons through Yahoo's API (with your own app's keys), saving the same files as the browser scripts: by default it refreshes the newest season's final weeks and leaves other seasons alone. `--check` writes nothing and shows what would change, plus any team-week whose starters don't add up to the score. The browser scripts stay as the fallback.

- Rivalry groups: list groups of managers, each with a title, under `rivalryGroups` in `data/league.json`, and the Rivalries tab ranks each group. Each season goes to the best record in games among the group, with points in those games breaking a tie; every game between them counts, playoffs included. It lists each season's winner with everyone's record and points, and all-time titles.

- Managers tab: a luck index (wins against the wins each week's scores deserved) and manager efficiency (points scored against the best lineup the roster allowed, bench points left, perfect lineups, losses the bench would have won).
- Waivers tab: best pickups, worst drops and each manager's waiver record. It needs `data/yahoo-moves.json`, which `npm run yahoo` now saves.
- Trades get a letter grade per side, and each manager a trade grade.
- Tables sort when you click a column heading.
- `scripts/refresh.sh` collects the newest season and rebuilds the site, for a weekly cron job.
- The champions banner's hash marks line up with its yard lines.
- Yahoo points against are rounded to cents, the tab underline and page edges line up at any display scaling, and saved trades keep their side order.

## 2.2.1 (2026-11-07)

- The draft board shows keepers for a season still in progress. Before, Keeper badges only appeared once a season was graded, so 2026's board had none.
- The Yahoo trades script waits and retries when Yahoo slows it down. Before, a throttled page read as a season with no trades.
- `keepers.json` names match a live Yahoo season's draft names, which carry the player's team and position.
- The README covers fixing keepers, in-progress seasons in the lineups script, and development.
- Tests run the real build on a sample league, and CI tests Node 22 (the server) and 24.

## 2.2.0 (2026-11-05)

- `data/keepers.json` marks keepers the platform missed, by year. Yahoo left the keeper icon off Luke's Sam LaPorta in 2024.

## 2.1.3 (2026-11-05)

- A link to a tab (like `#drafts`) opens at the top of the page instead of jumping past the header.
- On phones the chosen tab slides to the middle of the tab rail, and switching tabs keeps the rail where it is instead of scrolling back to the top.
- Tabs no longer shrink when pressed, which made them pop while swiping the rail.
- Swiping a table or the champions strip sideways no longer triggers Back or stretches the page. Taps no longer flash a grey box.

## 2.1.2 (2026-11-04)

- The Drafts tab's dropdown says "Big Board" instead of "Whole board".

## 2.1.1 (2026-11-04)

- Keepers worked out for a season Yahoo didn't mark (2023) follow the league's own pattern:
  - Only late-round picks qualify: rounds where at least 10% of picks were keepers in the marked seasons.
  - Each team gets at most the usual number of keepers, latest picks first.
  - Before, re-drafting your own player early counted as keeping him (Henry's round-2 Justin Fields and Keenan Allen in 2023).
- A league with no marked keeper seasons gets no guessed keepers.

## 2.1.0 (2026-11-04)

- New draft grades. Each pick is compared with what picks at that spot at that position usually score in the league. The expected points come from a curve fitted so it never rises later in the draft. A draft's grade is those differences added up, measured against every draft in league history, with no forced curve (an A is one standard deviation above the average draft). Best drafters use the same points.
- The Drafts tab has a manager dropdown: pick a manager to see their draft pick by pick, with points, expected points and value. Names in the grade list open that manager's draft.

## 2.0.3 (2026-11-04)

- A season in progress keeps every week that's final. The Yahoo history collector records it from Yahoo's "Week N Matchups" status, and Sleeper from its last scored week. Before, the latest week was always left out, even once it was final.

## 2.0.2 (2026-11-04)

- Weeks a team had no game (a playoff bye, or knocked out) no longer count toward best player games, bench points, top players or trades. A team's top "points left on the bench" was a bye week.
- Injured reserve no longer counts as points left on the bench.
- Trades are dated from the week of the trade. A player traded back to a team he'd been on before was credited from his first stint.
- Draft names drop the team and position Yahoo adds for the current season, so 2026's picks match their lineups.
- An unfinished season's table says "Standings", not "Final standings".
- The footer names the platforms the data actually came from.

## 2.0.1 (2026-11-04)

- The README's quick start has one path each for Sleeper-only, Yahoo-only and switched leagues. A test covers Yahoo-only leagues.

## 2.0.0 (2026-11-04)

- **Breaking:** `data/league.json` sets each platform's years on its own, so switching works in either direction:
  - Yahoo to Sleeper: `{ "yahoo": { "through": 2026 }, "sleeper": { "from": 2027 } }`
  - Sleeper to Yahoo: `{ "sleeper": { "through": 2024 }, "yahoo": { "from": 2025 } }`
  - The Sleeper league ID moves to `sleeper.league`.
  - Replaces `yahooThrough`, `sleeperFrom` and `sleeperLeague`.
- `npm run sleeper` also honors `sleeper.through`.
- Sleeper-only leagues are covered by tests and the README.
- Simpler README with a quick start.

## 1.2.0 (2026-11-04)

- `data/league.json` sets up a platform switch:
  - `yahooThrough` and `sleeperFrom` say which years come from which platform, and `prefer` breaks a tie.
  - `sleeperLeague` saves the league ID, and `name` sets the title.
- `npm run sleeper` stops at `sleeperFrom`, so a Sleeper league set up before the move is never collected. When there's nothing to save, it leaves existing files alone.

## 1.1.0 (2026-11-04)

- Sleeper leagues: `npm run sleeper -- <league id>` collects every season of a Sleeper league from Sleeper's public API, following each season back to the one before it. It covers history, weekly lineups and trades.
- Leagues that changed platforms: Yahoo and Sleeper seasons join into one history. Each year comes from one platform, Yahoo's copy first, and `data/managers.json` matches people across platforms.
- Sleeper's own keeper marks are used for its seasons. The same-team keeper rule no longer crosses a platform change.

## 1.0.0 (2026-11-03)

The Hall of Fame site in its own repo. Before this it lived in [move-the-chains](https://github.com/carsoreo/move-the-chains) (then called ff-discord-bot), versions v1.3.0–v1.7.0, which built and served it. This release is the same site as that repo's v1.7.0.

- Hall, Seasons, Record Book, Players, Trades, Rivalries and Drafts tabs.
- Browser collectors for history, lineups and trades.
- The build downloads Sleeper's player list itself and refreshes it weekly. Before, it read the bot's copy.
- `SITE_OUT` sets where the page is written, and `LEAGUE_NAME` sets the title.
- Hosted as a static file behind Caddy instead of being served by the bot.
