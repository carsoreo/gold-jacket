# gold-jacket

[![test](https://github.com/carsoreo/gold-jacket/actions/workflows/test.yml/badge.svg)](https://github.com/carsoreo/gold-jacket/actions/workflows/test.yml)

![Hall of Fame, painted on a football field](site/images/social-card.png)

A one-page Hall of Fame for your fantasy football league. It works with **Sleeper**, **Yahoo**, or both, for leagues that switched platforms, and for **redraft**, **keeper** and **dynasty** leagues.

Example: https://theboysff.duckdns.org

## What's on it

- **Hall:** champions and all-time standings.
- **Seasons:** final standings, awards and the playoff bracket for each year.
- **Record Book:** highest and lowest scores, blowouts, closest games, streaks.
- **Managers:** a luck index (wins against what the scores deserved) and manager efficiency (how close each lineup came to the best one available).
- **Players:** best player games, each manager's top players, best and worst draft picks, best drafters.
- **Trades:** every trade graded on the players and draft picks each side got ([how](#how-trades-are-graded)), the most lopsided ones, trade records, and what a pick in each round is worth.
- **Waivers:** best pickups, worst drops and each manager's waiver record (Sleeper, or Yahoo's API).
- **Rivalries:** head-to-head records between any two managers, and optional rivalry groups.
- **Drafts:** every draft board with grades, or one manager's draft pick by pick.

The Players, Trades and Waivers tabs, manager efficiency and draft grades appear once you've collected lineups, trades, and adds and drops. Tables with arrows in their headings sort by any column.

Every view has its own link, so an argument can be settled with one. Pick what you want to show and press **Copy link**, or the link icon beside a list:

| Link | Opens |
|---|---|
| `#rivals/Ann/Bob` | Ann against Bob |
| `#seasons/2024` | One season |
| `#trades/2024` | One season's trades |
| `#drafts/2024`, `#drafts/2024/Ann` | A draft board, or one manager's draft |
| `#records/closest-games` | One list, by its title (works on every tab with lists) |

## Quick start

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/carsoreo/gold-jacket.git
cd gold-jacket
```

Then collect your league's data and build. Pick your setup:

| Your league is on | Do this |
|---|---|
| **Sleeper only** | `npm run sleeper -- <league id>` ([details](#sleeper)) |
| **Yahoo only** | `npm run yahoo` with API keys, or the Yahoo scripts in your browser ([details](#yahoo)) |
| **Both** (you switched) | Collect both, then add `data/league.json` ([details](#leagues-that-switched-platforms)) |

```bash
npm run site
```

Open `data/site/index.html` in a browser. No `data/league.json` is needed for a Sleeper league.

## Redraft, keeper or dynasty

The page adapts to the kind of league you have:

| | Redraft | Keeper | Dynasty |
|---|---|---|---|
| **A traded player counts for** | The rest of that season | The rest of that season, and later seasons as a keeper | All he has scored since, plus today's market value |
| **A traded pick counts for** | What that spot has been worth in your drafts | The same, by how many players are already gone | The rookie-pick market |
| **Drafts are graded on** | Points that season | Points that season, keepers left out | Careers so far, startup and rookie drafts apart |

Sleeper says which kind yours is. Yahoo doesn't: a league with keeper marks is taken as keeper, any other as redraft. To set it yourself, for a dynasty league on Yahoo say, add it to `data/league.json`:

```json
{ "type": "dynasty" }
```

## Collecting your data

All league data is saved in `data/`, which is never committed.

### Sleeper

```bash
npm run sleeper -- <league id>
```

The league ID is the number in your league's URL (pasting the whole URL works too): `sleeper.com/leagues/<league id>`. Any season's will do: earlier and later ones are found automatically. It takes under a minute. Run `npm run sleeper` again any time to pick up new weeks, without the ID, and it moves on to the new season by itself.

### Yahoo

Yahoo leagues need a folder named `data` in the project for their files (`mkdir data`).

Yahoo only gives fantasy data to approved apps. You can [apply for access](https://sports.yahoo.com/developer/access/), or skip the API and use the [browser scripts](#without-api-access) below.

#### With API access

```bash
npm run yahoo -- --check 2026   # writes nothing: shows what would change
npm run yahoo                   # refresh the newest season
npm run yahoo -- 2024 2025      # or name seasons
```

1. **List your seasons** in `data/league.json`, each with its league number (step 1 [below](#without-api-access) says where to find them):

   ```json
   { "name": "Our League", "yahoo": { "seasons": { "2024": 11111, "2025": 22222 } } }
   ```
2. **Set the keys** in the environment: `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET` and `YAHOO_REFRESH_TOKEN` (for example with `node --env-file=<your .env> scripts/yahoo.js`). The refresh token comes from signing in to your app once; [move-the-chains](https://github.com/carsoreo/move-the-chains#yahoo-leagues) has a script for that.
3. **Run it.** It reads standings, scores, drafts, weekly lineups, trades, and adds and drops, only for weeks that are final, and replaces those seasons in `data/yahoo-history.json`, `yahoo-lineups.json`, `yahoo-trades.json` and `yahoo-moves.json`. Other seasons stay as they were. A season takes a few minutes, since it pauses between requests.

A season that looks wrong isn't saved, and the script lists why: less than you already have (teams, games, picks, trades, final weeks), missing scores or standings, or starters that don't add up to the team's score. If it's right after all, say because the commissioner changed a score by hand, add `--force` once.

Managers and keeper marks already saved are kept, because the API has no keeper flag.

#### Without API access

These scripts read your league's pages in your browser instead:

| Script | What it collects | Time |
|---|---|---|
| [`yahoo-history-browser.js`](scripts/yahoo-history-browser.js) | Standings, scores, drafts (required) | ~10 min |
| [`yahoo-lineups-browser.js`](scripts/yahoo-lineups-browser.js) | Weekly lineups (for Players and draft grades) | ~2 hours |
| [`yahoo-trades-browser.js`](scripts/yahoo-trades-browser.js) | Trades (for Trades) | ~1 min |

1. **Find your league numbers.** On your Yahoo profile, open **Fantasy → History** and open each season of your league. The number at the end of its URL is that season's league number.
2. **List your seasons** in the `SEASONS` list at the top of the script. For lineups, also give the weeks in each season, and set `TEAMS` below it to the number of teams in your league.
3. **Run the script.** Sign in to Yahoo Fantasy, press F12, open **Console**, paste the script and press Enter. The first time, the browser may ask you to type `allow pasting` before it lets you.
4. **Save the result.** When it finishes, click the button it shows, then paste into the file it names in `data/`.

Tips:
- Yahoo slows down fast readers, so the scripts pause between pages. Leave the tab open.
- If a script stops, run it again. It continues where it left off.
- For a season still in progress, give the lineups script only the weeks that are final. A week read mid-week keeps its partial points.

## Leagues that switched platforms

Collect both platforms as above, then tell the site which years come from where in `data/league.json`.

**Yahoo, then Sleeper** (the move happened in 2027):

```json
{
  "yahoo":   { "through": 2026 },
  "sleeper": { "from": 2027, "league": "<league id>" }
}
```

**Sleeper, then Yahoo** (the move happened in 2025):

```json
{
  "sleeper": { "through": 2024, "league": "<league id>" },
  "yahoo":   { "from": 2025 }
}
```

- `from` and `through` set the years each platform covers. Seasons outside them are ignored, so a test league you set up before switching never shows up. `npm run sleeper` skips those seasons too.
- `league` saves your Sleeper league ID, so `npm run sleeper` works without it. Sleeper gives your league a new ID every season, but any season's works.
- Without `league.json`, each year uses Yahoo if Yahoo has it, otherwise Sleeper. Add `"prefer": "sleeper"` to flip that.

**Match people across platforms.** Usernames differ between Sleeper and Yahoo, so list who's who in `data/managers.json`, with the name to show on the right:

```json
{ "annthegreat": "Ann", "bob_1987": "Bob" }
```

Anyone left out shows up as a separate manager. The same file also merges a nickname someone changed between seasons.

## Settings

| Where | Setting | What it does |
|---|---|---|
| `data/league.json` | `name` | League name shown on the site (default: the name on Sleeper) |
| `data/league.json` | `type` | `redraft`, `keeper` or `dynasty` ([details](#redraft-keeper-or-dynasty)) |
| `data/league.json` | `url` | The site's address, like `https://example.com`, so links pasted in a chat show a picture ([details](#link-previews)) |
| `data/league.json` | `yahoo`, `sleeper` | Years each platform covers, as above, and `yahoo.seasons`, the league numbers for the API |
| `data/league.json` | `prefer` | Platform that wins a year both have |
| `data/league.json` | `rivalryGroups` | Groups of managers ranked against each other on the Rivalries tab ([details](#rivalry-groups)) |
| `data/league.json` | `drafts` | Teams, keepers and extra picks in drafts to come, when they change ([details](#a-draft-that-will-be-different)) |
| `data/managers.json` | | Merges names across platforms and seasons |
| `data/keepers.json` | | Keepers the platform missed, by year ([details](#fixing-keepers)) |
| `data/extra-picks.json` | | Traded picks the platform couldn't record ([details](#picks-the-platform-cant-record)) |
| Environment | `SITE_OUT` | Folder to write the page to (default `data/site`) |
| Environment | `LEAGUE_NAME` | League name, overriding `league.json` |
| Environment | `SITE_URL` | The site's address, overriding `url` in `league.json` |

## How the numbers work

- **Draft value:** where a player was taken at his position versus where he finished at it. "Claimed WR49, finished WR4" is +45. Keepers count as taken before the draft.
- **Draft grades:** each pick is compared with what picks at that spot at that position have scored in your league (the 12th WR claimed, say). A draft's grade is those differences added up, measured against every draft in league history, so a strong year can have several A's and a weak one none. Keepers aren't graded. Dynasty drafts are graded [another way](#dynasty-leagues).
- **Auctions** on Sleeper have no draft order, so players are listed and graded by price, the most expensive first.
- **Playoff brackets** are worked out backwards from the final standings: the last week's game between 1st and 2nd, then the game each side won to get there. A season where that doesn't add up (two-week rounds, say) shows no bracket.
- **Trade winners** are the side that got more value in players and draft picks ([how trades are graded](#how-trades-are-graded)).
- **Waiver pickups** count the points a player started for the team that added him until it dropped or traded him. Drops count what he then started elsewhere. Weeks a team had no game don't count.
- **Manager efficiency** is the points your starters scored against the best lineup the roster could have set that week. Best ball seasons are left out, since nobody sets those lineups.
- **Luck index** compares head-to-head wins with the wins each week's score deserved. In leagues with a second game against the median, standings count both games and luck only the first.
- **Best regular seasons** go by win percentage (a tie is half a win), then points.
- **Champions and awards** appear once the season's last playoff week is final.
- **Keepers** come from the platform: Sleeper always marks them, and Yahoo marks them with an icon on its draft results. For a Yahoo season with no marks at all, the site guesses from the league's other seasons: late-round picks of players the manager ended the year before with, up to the usual number per team.

### Rivalry groups

A group of two or more managers ranked against each other, set in `data/league.json` with a title and the managers as the site shows them. Add as many groups as you like:

```json
{ "rivalryGroups": [{ "title": "The Old Guard", "managers": ["Manager A", "Manager B", "Manager C"] }] }
```

Each season goes to the best record in the games the group played against each other, and points scored in those games break a tie. Every game between them counts, playoffs and consolation games included. The Rivalries tab shows each season's winner with everyone's record and points, and all-time titles. Without `rivalryGroups` nothing extra appears, and a group naming a manager the site doesn't know is skipped with a warning.

### How trades are graded

Everything is counted in points above what a free agent at that position would have scored, so a pick can be weighed against a player.

- **A player** counts for the rest of the season he was traded in. In a keeper league he also counts for each season after it that someone keeps him, above what an ordinary keeper gives, since he takes up a keeper spot. Weeks and seasons still to come are estimated, from his pace so far and from how players that good have held up in your league.
- **A pick** counts for what picks at that spot have been worth in your own drafts: a smooth curve through every pick made, not the one player it became. It goes by how many players are gone, keepers included, so a draft with fewer keepers has better picks. Used picks go by the exact spot they had (1.03 is round 1, pick 3). Picks in the next draft count as early, mid or late by the standings, and picks further out as mid.
- **Grades** compare the gap between the two sides with the average gap in your league's trades. An A is more than a full gap ahead, and a C on both sides is a trade nobody won. Trades of only picks, and trades with nothing listed on one side, aren't graded.

Picks are valued once 100 have been made in finished seasons (only drafts with keepers, in a keeper league). Before that, trades with players on both sides are graded on the players alone, keeper value included.

### Dynasty leagues

One league's few rookie drafts can't say what a player's career or a rookie pick is worth, so dynasty leagues use today's market: the weekly expert rankings published as open data by [DynastyProcess](https://github.com/dynastyprocess/data). The build downloads them once a week and keeps a copy in `data/dynasty-values.json`. Your page still loads nothing from other servers.

- **A player** counts for every point above a free agent he has scored as a starter since the trade, on any team, plus what his rank today says about the rest of his career.
- **A pick** counts for the rookie market at that spot: the exact one once it's used, early, mid or late for the next draft, and the middle of the round further out. Trades of picks for picks are graded too.
- **From ranks to points:** the 320 best-ranked players hold about 5.5 seasons' worth of everything your league's starters score above free agents, shared out along a curve that falls with rank. Both come from checking every ranked player from 2020 to 2026 against what he went on to score. A league that starts two quarterbacks, or a superflex, uses those rankings.
- **Drafts:** a pick's value is his whole career so far plus today's market value, against what that spot in that draft was worth. Startup and rookie drafts are graded apart, once the season is over. A rookie draft held beside the startup in a league's first year is shown but not graded.

Grades move as the market does: a trade is judged by what is known today, not on the day. If the values can't be downloaded and there is no copy, trades with players on both sides are graded on points so far, and drafts aren't graded.

### A draft that will be different

The next draft is taken to have as many teams and keepers as the last one. If that's changing, say so by year in `data/league.json`:

```json
{ "drafts": { "2027": { "teams": 11, "keepers": 4, "extraPicks": [[1, 4]] } } }
```

`keepers` is per team. Teams and keepers carry on to the years after. `extraPicks` are extra first-round picks that year, each with the first and last spot it could land on, such as a lottery pick.

### Picks the platform can't record

Yahoo only trades picks for the next draft. If a deal also had later picks, add them by year in `data/extra-picks.json`, each manager with what they received:

```json
{ "2026": [{ "date": "Oct 16", "picks": { "Ann": ["2028 Round 2"], "Bob": ["2028 Round 9", "2029 Round 10"] } }] }
```

They're added to the trade between those managers on that date. The build warns when it can't find exactly one.

### Fixing keepers

Platforms sometimes get keepers wrong, and a guess can be off (say the league kept 4 that year instead of 5). List the right ones by year in `data/keepers.json`:

```json
{ "2024": ["Sam LaPorta"] }
```

Names match however the platform spells them ("CJ Stroud" finds "C.J. Stroud"), and the build warns about any it can't find. A season with any keeper marked counts as fully marked, so for a season the platform didn't mark at all, list every keeper. That replaces the guess.

### Link previews

Discord, GroupMe and other chats read a page's title, description and picture when someone pastes a link. The title and description always work. The picture needs the site's full address, so set it in `data/league.json`:

```json
{ "url": "https://example.com" }
```

The picture is the same for every league. To change it, edit [`site/images/social-card.html`](site/images/social-card.html), open it in a browser and save its `#card` element as `social-card.png` (1200x630) and `#icon` as `apple-touch-icon.png` (180x180). In browser developer tools, right-click the element and choose **Capture node screenshot**.

## Hosting

The page is one HTML file with its fonts and data inside, plus two images beside it, so any static host works. It loads nothing from other servers. The example uses a free Oracle Cloud server, a free [DuckDNS](https://www.duckdns.org) address and [Caddy](https://caddyserver.com) for https:

```
yourname.duckdns.org {
	root * /srv/hall-of-fame
	file_server
}
```

To rebuild there: `git pull && SITE_OUT=/srv/hall-of-fame npm run site`.

### Weekly refresh

A server can keep the page current by itself, from Sleeper or with Yahoo API keys. [`scripts/refresh.sh`](scripts/refresh.sh) pulls the code, copies the league's files to `data/backup/<date>/`, collects the newest results and rebuilds. It collects from the platform your newest season is on; set `COLLECT=yahoo` or `COLLECT=sleeper` to choose. If a step fails or the data looks wrong, it stops with an error and the page stays as it was.

Run it once by hand to check your setup:

```bash
ENV_FILE=/home/me/.env SITE_OUT=/srv/hall-of-fame scripts/refresh.sh
```

Leave `ENV_FILE` out for Sleeper, which needs no keys.

Then schedule it for Tuesday mornings, once the week is final. With cron, whose times are in the server's time zone:

```
40 10 * * 2 ENV_FILE=/home/me/.env SITE_OUT=/srv/hall-of-fame /home/me/gold-jacket/scripts/refresh.sh >> /home/me/hof-refresh.log 2>&1
```

Or with systemd, which can try again after a failure and catches up if the server was off. Save these in `/etc/systemd/system/`, then run `sudo systemctl enable --now hof-refresh.timer`:

```ini
# hof-refresh.service
[Unit]
Description=Refresh the Hall of Fame site
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=6h
StartLimitBurst=3

[Service]
Type=oneshot
User=me
Environment=ENV_FILE=/home/me/.env SITE_OUT=/srv/hall-of-fame
ExecStart=/home/me/gold-jacket/scripts/refresh.sh
Restart=on-failure
RestartSec=45min
```

```ini
# hof-refresh.timer
[Timer]
OnCalendar=Tue 10:40 America/New_York
Persistent=true

[Install]
WantedBy=timers.target
```

`journalctl -u hof-refresh` shows how each run went.

## Development

No dependencies, just Node 22+. Tests use Node's built-in runner:

```bash
npm test
```

| Path | What's in it |
|---|---|
| `src/history.js` | Standings, records, awards and head-to-head from season results |
| `src/players.js` | Player stats, keepers and draft grades from weekly lineups |
| `src/trades.js` | Trade winners, grades and trade records |
| `src/values.js` | What players, keepers and draft picks are worth |
| `src/league-type.js` | Redraft, keeper or dynasty |
| `src/dynasty-values.js` | The dynasty market: downloads DynastyProcess's values and turns ranks into points |
| `src/waivers.js` | Pickups, drops and waiver records |
| `src/managers.js` | The luck index and manager efficiency |
| `scripts/bracket.js` | The playoff bracket of a finished season |
| `src/sources.js` | Which platform each season comes from, and `keepers.json` fixes |
| `src/sleeper.js` | Converts Sleeper's API responses to the shared season format |
| `src/sleeper-players.js` | Sleeper's player list, downloaded once a week |
| `src/yahoo-api.js` | Reads a season through Yahoo's API, and checks it before it's saved |
| `scripts/` | The build, the Sleeper and Yahoo API collectors, and the Yahoo browser collectors |
| `site/template.html` | The page: markup, styles and script in one file; the build adds the data, fonts and head tags |
| `site/fonts/` | The page's fonts, with their licenses |
| `site/images/` | The link-preview picture and home-screen icon, and the page they are rendered from |
| `test/` | Unit tests per module, plus `build.test.js`, which runs the real build on a sample league |

CI runs the tests on Node 22 and 24 for every push. The Yahoo browser collectors run in Yahoo's pages, so they aren't covered by tests; check a fresh collection against Yahoo by hand.

## Support

If this saved you some time, you can buy me a coffee. It stays free either way.

[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a_coffee-187542?style=for-the-badge&logo=buymeacoffee&logoColor=white)](https://buymeacoffee.com/carsore)

## License

[MIT](LICENSE). The fonts in `site/fonts/` are under the SIL Open Font License, with each license beside them.
