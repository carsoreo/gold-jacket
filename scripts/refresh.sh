#!/bin/sh
# Weekly refresh for a server: pull the code, collect the newest Yahoo season through the API and rebuild the page.
# Any step that fails stops it with an error, and the page stays as it was.
# ENV_FILE is a file with the three YAHOO_ keys (leave it out if they are already in the environment);
# SITE_OUT is the folder the page is served from.
# Cron, Tuesdays at 10:40 (once Yahoo has closed the week):
#   40 10 * * 2 ENV_FILE=/home/me/.env SITE_OUT=/srv/hall-of-fame /home/me/league-hall-of-fame/scripts/refresh.sh >> /home/me/hof-refresh.log 2>&1
set -e
cd "$(dirname "$0")/.."
git pull --ff-only
backup="data/backup/$(date +%F)"
if [ ! -d "$backup" ]; then # a second run the same day keeps the first copy
  rm -rf "$backup.new"
  mkdir -p "$backup.new"
  for f in data/yahoo-*.json; do [ ! -f "$f" ] || cp -p "$f" "$backup.new/"; done
  mv "$backup.new" "$backup"
fi
node ${ENV_FILE:+--env-file="$ENV_FILE"} scripts/yahoo.js
node scripts/build-site.js
