import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleeperPlayers, PLAYERS } from '../src/sleeper-players.js';

test("a broken download keeps the player list that's there, and a good one replaces it", async (t) => {
  const home = process.cwd(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'players-'));
  process.chdir(dir);
  t.after(() => { process.chdir(home); fs.rmSync(dir, { recursive: true }); });
  t.mock.method(console, 'warn', () => {});
  fs.mkdirSync('data');
  const old = { 1: { full_name: 'Old List' } }, monthAgo = Date.now() / 1000 - 30 * 86400;
  for (const body of ['{"1": {"full_na', '<html>busy</html>', 'null', '{}']) {
    fs.writeFileSync(PLAYERS, JSON.stringify(old));
    fs.utimesSync(PLAYERS, monthAgo, monthAgo);
    t.mock.method(globalThis, 'fetch', async () => new Response(body));
    assert.deepEqual(await sleeperPlayers(), old, body);
  }
  t.mock.method(globalThis, 'fetch', async () => new Response('{"2": {"full_name": "New List"}}'));
  assert.deepEqual(await sleeperPlayers(), { 2: { full_name: 'New List' } });
});
