// End to end: runs the real build script on a small league in a temp folder and checks the page it writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const script = new URL('../scripts/build-site.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const team = (id, manager, rank) => ({ id, name: `${manager} FC`, manager, rank, wins: 1, losses: 1, ties: 0, pf: 200, pa: 200 });
const season = (year, games) => ({
  year, leagueId: String(year), playoffStart: 3, teams: [team(1, 'Ann', 1), team(2, 'Bob', 2)],
  weeks: [1, 2, 3].map((week) => ({ week, games: week <= games ? [[{ team: 1, points: 100 + week }, { team: 2, points: 90 }]] : [[{ team: 1, points: 0 }, { team: 2, points: 0 }]] })),
  draft: [{ round: 1, pick: 1, player: 'Kept Guy', team: 1, keeper: true }, { round: 1, pick: 2, player: 'Missed Mark', team: 2 }],
});

function build(files, env = {}, raw = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hof-'));
  try {
    fs.mkdirSync(path.join(dir, 'data'));
    for (const [name, json] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'data', name), JSON.stringify(json));
    for (const [name, text] of Object.entries(raw)) fs.writeFileSync(path.join(dir, 'data', name), text);
    const run = spawnSync(process.execPath, [script], { cwd: dir, env: { ...process.env, SITE_URL: '', ...env }, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(run.stderr);
    const html = fs.readFileSync(path.join(dir, 'data/site/index.html'), 'utf8');
    return { out: run.stdout, warnings: run.stderr, html, files: fs.readdirSync(path.join(dir, 'data/site')).toSorted(), data: JSON.parse(html.match(/const D = (.*);\n/)[1]) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the build writes one page with the league data and a script that parses', () => {
  const { out, warnings, html, data } = build({
    'yahoo-history.json': [season(2025, 3), season(2026, 2)],
    'league.json': { name: 'Test League' },
    'keepers.json': { 2025: ['Missed Mark', 'Not Drafted'] },
  });
  assert.match(out, /2 seasons, 2 managers/);
  assert.match(warnings, /keepers.json: no pick named 2025 Not Drafted/);
  assert.equal(data.league, 'Test League');
  assert.deepEqual(data.platforms, ['Yahoo']);
  assert.equal(data.players, null); // no lineups collected
  assert.equal(data.seasons.find((s) => s.year === 2025).champion, 'Ann');
  // Keeper marks reach the draft board, including the season still in progress and keepers.json fixes.
  assert.deepEqual(data.seasons.map((s) => s.draft.map((d) => d[4])), [[1, 1], [1, 0]]);
  assert.doesNotMatch(html, /\/\*DATA\*\/null/);
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(code));
});

test("the Drafts tab opens on the newest season that has drafted, not on the empty one after it", () => {
  const { html, data } = build({ 'yahoo-history.json': [season(2025, 3), { ...season(2026, 0), draft: [] }] });
  const opensOn = (D) => vm.runInNewContext(html.match(/const newestDraft = (.*?); \/\//)[1], { D, years: [2026, 2025] });
  assert.equal(opensOn(data), 2025);
  assert.equal(opensOn({ seasons: data.seasons.map((s) => ({ ...s, draft: [] })) }), 2026); // nobody has drafted yet
  assert.match(html, /sameName\(years, y\) \?\? newestDraft/);
});

test("a season without a finished game yet isn't called live, and the Seasons tab opens on the one before", () => {
  const { html, data } = build({ 'yahoo-history.json': [season(2025, 3), season(2026, 0)] });
  assert.deepEqual(data.seasons.map((s) => s.ahead), [undefined, true]);
  assert.equal(data.through, null);
  assert.match(html, /s\.ahead \? 'Next' : 'Live'/);
  assert.equal(vm.runInNewContext(html.match(/const newest = (.*?); \/\//)[1], { D: data, years: [2026, 2025] }), 2025);
  assert.ok(!('ahead' in build({ 'yahoo-history.json': [season(2025, 3), season(2026, 2)] }).data.seasons[1]));
});

test("a list with nothing in it says so, and nobody leads before the first win", () => {
  const { html, data } = build({ 'yahoo-history.json': [season(2026, 0)] });
  assert.deepEqual(data.records.highScores, []);
  const run = (name) => html.match(new RegExp(`const ${name} = [\\s\\S]*?\\n(?=const|\\$)`))[0];
  const list = vm.runInNewContext(`const SHORT = 5, slug = String, copyButton = () => ''; ${run('list')}; list`, {});
  assert.match(list('Highest scores', []), /Nothing here yet/);
  assert.doesNotMatch(list('Highest scores', [['1', 'Ann', '2026']]), /Nothing here yet/);
  assert.equal(vm.runInNewContext(`${run('leader')}; leader.manager`, { D: { managers: [{ manager: 'Ann', winPct: 0 }] } }), undefined);
});

test('on the champions strip only a word of more than 20 letters may break, and names stay escaped', () => {
  const { html } = build({ 'yahoo-history.json': [season(2025, 3)] });
  const words = vm.runInNewContext(`${html.match(/const esc = .*\n/)[0]}${html.match(/const words = .*\n/)[0]}; words`, {});
  assert.equal(words('Featherstonehaugh Fitzgerald-Montgomery'), 'Featherstonehaugh Fitzgerald-Montgomery');
  assert.equal(words('Jo xX_TouchdownMachine2026_Xx'), 'Jo <span class="cut">xX_TouchdownMachine2026_Xx</span>');
  assert.equal(words('<b>'), '&#60;b&#62;');
  assert.equal(words(undefined), '');
});

test('LEAGUE_NAME overrides the name, and a league with no data fails clearly', () => {
  assert.equal(build({ 'yahoo-history.json': [season(2025, 3)] }, { LEAGUE_NAME: 'Override' }).data.league, 'Override');
  assert.throws(() => build({}), /No league data/);
  assert.throws(() => build({ 'yahoo-history.json': [season(2025, 3)], 'league.json': { yahoo: { from: 2030 } } }), /leave out every season/);
});

test('a mistake in a data file is named in one sentence, without a stack trace', () => {
  const fails = (text) => { try { build({}, {}, { 'league.json': text }); } catch (err) { return err.message; } };
  assert.match(fails('{\n  "name": "Dads",\n}'), /^data\/league\.json isn't valid JSON.*\n$/);
  assert.doesNotMatch(fails('{\n  "name": "Dads",\n}'), /\n\s+at /);
  assert.match(fails(' '), /^data\/league\.json is empty/);
  assert.match(fails('\uFEFF{}'), /^No league data yet/); // a byte order mark is fine
});

test("the league's name and type come from Sleeper, and league.json overrides both", () => {
  const s = (over = {}) => ({ ...season(2025, 3), draft: [], ...over });
  const page = (seasons, config) => { const { data, warnings } = build({ 'sleeper-history.json': seasons, 'league.json': config ?? {} }); return [data.league, data.type, warnings]; };
  assert.deepEqual(page([s()]), ['Our League', 'redraft', '']);
  assert.deepEqual(page([s({ leagueName: '2025 Dads', type: 'dynasty' })]), ['Dads', 'dynasty', '']);
  assert.deepEqual(page([s({ leagueName: 'Dads', type: 'dynasty' })], { name: 'Mine', type: 'keeper' }), ['Mine', 'keeper', '']);
  assert.match(page([s()], { type: 'dynsty' })[2], /"type" has to be redraft, keeper or dynasty, not "dynsty". Going by the data instead: redraft/);
});

test("text from the data can't break out of the page's script", () => {
  const s = season(2025, 3);
  s.teams[0].name = '</script><script>alert(1)</script>';
  const { html, data } = build({ 'yahoo-history.json': [s] });
  assert.equal(html.match(/<\/script>/g).length, 1);
  assert.equal(data.seasons[0].teams[0].name, s.teams[0].name);
});

test('names with replacement patterns in them come through as they are', () => {
  const s = season(2025, 3);
  const name = "Cash $' $` $& $$ $1 Money";
  s.teams[0].name = name;
  const { html, data } = build({ 'yahoo-history.json': [s], 'league.json': { name } });
  assert.equal(data.seasons[0].teams[0].name, name);
  assert.equal(data.league, name);
  assert.ok(html.includes("<title>Cash $&#39; $` $&#38; $$ $1 Money Hall of Fame</title>"));
  assert.equal(html.match(/<!doctype html>/g).length, 1);
  assert.equal(html.match(/<title>/g).length, 1);
});

const metaTag = (html, name) => html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`))?.[1];

test('the head describes the league, and escapes its name', () => {
  const { html } = build({ 'yahoo-history.json': [season(2024, 3), season(2025, 3)], 'league.json': { name: '"><script>alert(1)</script> & \'Co\'' } });
  const head = html.slice(0, html.indexOf('</head>'));
  assert.equal(metaTag(head, 'og:title'), '&#34;&#62;&#60;script&#62;alert(1)&#60;/script&#62; &#38; &#39;Co&#39; Hall of Fame');
  assert.match(metaTag(head, 'description'), /^Champions, .* 2024 to 2025\.$/);
  assert.equal(metaTag(head, 'og:description'), metaTag(head, 'description'));
  assert.doesNotMatch(head, /<script/);
  assert.match(head, /<link rel="icon" type="image\/svg\+xml" href="data:/);
});

test('the link picture and address appear only when the site address is known', () => {
  const files = { 'yahoo-history.json': [season(2025, 3)] };
  const without = build(files);
  for (const tag of ['og:url', 'og:image']) assert.equal(metaTag(without.html, tag), undefined);
  assert.equal(metaTag(without.html, 'twitter:card'), 'summary');

  const league = build({ ...files, 'league.json': { url: 'https://example.com/hof' } }).html;
  assert.equal(metaTag(league, 'og:url'), 'https://example.com/hof/');
  assert.equal(metaTag(league, 'og:image'), 'https://example.com/hof/social-card.png');
  assert.equal(metaTag(league, 'twitter:card'), 'summary_large_image');

  const env = build({ ...files, 'league.json': { url: 'https://example.com' } }, { SITE_URL: 'https://example.org/index.html?x="1"#hall' }).html;
  assert.equal(metaTag(env, 'og:image'), 'https://example.org/social-card.png');

  for (const url of ['javascript:alert(1)', 'example.com', 'ftp://example.com']) {
    const bad = build(files, { SITE_URL: url });
    assert.equal(metaTag(bad.html, 'og:image'), undefined, url);
    assert.match(bad.warnings, /isn't an http\(s\) address/);
  }
});

test('the page is one file: fonts are inside it, it asks no other server for anything, and its images sit beside it', () => {
  const { html, files } = build({ 'yahoo-history.json': [season(2025, 3)] });
  assert.deepEqual(files, ['apple-touch-icon.png', 'index.html', 'social-card.png']);
  const faces = [...html.matchAll(/@font-face \{[^}]*url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
  assert.equal(faces.length, 5);
  for (const [, b64] of faces) assert.equal(Buffer.from(b64, 'base64').subarray(0, 4).toString(), 'wOF2');
  assert.doesNotMatch(html, /<!--HEAD-->|\/\*FONTS\*\/|SCRIPT_HASH/);
  assert.doesNotMatch(html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), /https?:\/\//);
  assert.ok(html.length < 400_000, `${html.length} bytes before any real data`);
});

test('the content security policy allows this script and nothing else', () => {
  const { html } = build({ 'yahoo-history.json': [season(2025, 3)] });
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.ok(policy.includes(`script-src 'sha256-${crypto.createHash('sha256').update(script).digest('base64')}';`));
  assert.doesNotMatch(html, /<[^>]+\son\w+=/); // no inline handlers, which it would block
});

test('the page knows which week a season in progress runs through', () => {
  assert.deepEqual(build({ 'yahoo-history.json': [season(2025, 3), { ...season(2026, 2), finalThrough: 2 }] }).data.through, { year: 2026, week: 2 });
  assert.equal(build({ 'yahoo-history.json': [season(2025, 3)] }).data.through, null);
});

test('league.json rivalryGroups adds each group, and warns about names it does not know', () => {
  const s = season(2025, 3);
  s.teams.push(team(3, 'Cat', 3));
  s.weeks[1].games.push([{ team: 3, points: 120 }, { team: 1, points: 80 }]);
  assert.deepEqual(build({ 'yahoo-history.json': [s] }).data.rivalryGroups, []);
  const { data, html } = build({ 'yahoo-history.json': [s], 'league.json': { rivalryGroups: [{ title: 'Trio', managers: ['Ann', 'Bob', 'Cat'] }, { title: 'Pair', managers: ['Ann', 'Bob'] }] } });
  assert.deepEqual(data.rivalryGroups.map((g) => g.title), ['Trio', 'Pair']);
  assert.deepEqual(data.rivalryGroups[0].allTime.map((r) => [r.manager, r.titles]), [['Cat', [2025]], ['Ann', []], ['Bob', []]]); // Cat 1-0 beats Ann's 3-1
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(code));
  const bad = build({ 'yahoo-history.json': [s], 'league.json': { rivalryGroups: [{ title: 'Odd', managers: ['Ann', 'Bob', 'Zed'] }] } });
  assert.deepEqual(bad.data.rivalryGroups, []);
  assert.match(bad.warnings, /league.json rivalry group "Odd": .*no manager named Zed/);
});
