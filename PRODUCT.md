# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The ten managers of "The Boys", a 10-team Yahoo fantasy football league that has run since 2020 (moving to Sleeper next season), and the friends around them. They are college-age friends who talk in a GroupMe chat and a Discord server. *(Inferred: they mostly open the site on a phone from a link dropped in GroupMe or Discord, usually mid-argument.)*

## Product Purpose
The CO Fantasy Bot Hall of Fame is the league's permanent history: who won each year, all-time standings, the record book, head-to-head rivalries, trades, waivers and every draft. It answers the questions the group chat argues about. Success: someone settles an argument with a link.

## Positioning
Built from this league's own seven seasons of real results, run by a league member. It carries the league's own in-jokes, like the bot's "BUM OF THE WEEK", instead of a generic platform's.

## Operating Context
- Opened from links in GroupMe and Discord.
- Rebuilt by `npm run site` from collected Yahoo history, weekly during the season.
- Served as a static file by Caddy on the league bot's Oracle VM.
- Seasons run September to January. The current season shows as in progress until it finishes.

## Capabilities and Constraints
- A single self-contained HTML file in vanilla JS, with the fonts and the league data put in at build (`site/template.html`, built by `scripts/build-site.js`). Two images sit beside it: the link-preview picture and the phone home-screen icon.
- Sections: Hall (champions, all-time standings), Seasons (awards, playoff bracket, standings), Record Book, Managers (luck and lineup efficiency), Players, Trades, Waivers, Rivalries (head-to-head, rivalry groups and the matrix), Drafts (full boards and each manager's draft).
- Every view has its own link: a season, a season's trades, a head-to-head pair, a draft, one manager's draft, or a single record list. Back and Forward step through them.
- Data on hand: team names, manager nicknames, final ranks, records, points for and against, weekly scores, playoff weeks, draft picks, weekly lineups with player points, trades, and adds and drops. Lineups are what make draft and trade grades possible.
- Not available: photos, logos and emails.
- 12 managers across 7 seasons, 10 teams per season.

## Brand Commitments
League name "The Boys". The bot's voice is casual, roast-friendly and emoji-light, as in "😂😂 BUM OF THE WEEK 😂😂". *(Inferred: there is no logo or palette to keep.)*

## Evidence on Hand
- Real league history in `data/yahoo-history.json` (gitignored).
- No imagery assets. Nothing fabricated: every number shown must come from the data.

## Product Principles
1. Every stat is real and traceable to a week and a season.
2. Answer the argument fast: the record, the margin, the date.
3. Honor champions, roast bums. Both are part of the league's culture.
4. Phone-first, because links get opened in chats.

## Accessibility & Inclusion
Readable contrast on phones outdoors. Tables must scroll rather than break on narrow screens. Everything works from the keyboard, sort changes and copied links are announced to screen readers, tap targets are 44px tall, and reduced motion is respected.
