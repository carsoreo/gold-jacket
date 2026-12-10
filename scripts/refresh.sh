#!/bin/sh
# Weekly refresh for a server: pull the code, collect the newest Yahoo season through the API and rebuild the page.
# ENV_FILE is a file with the three YAHOO_ keys (leave it out if they are already in the environment);
# SITE_OUT is the folder the page is served from.
# Cron, Tuesdays at 9:00:
#   0 9 * * 2 ENV_FILE=/home/me/.env SITE_OUT=/srv/hall-of-fame /home/me/league-hall-of-fame/scripts/refresh.sh >> /home/me/hof-refresh.log 2>&1
set -e
cd "$(dirname "$0")/.."
git pull --ff-only
node ${ENV_FILE:+--env-file="$ENV_FILE"} scripts/yahoo.js
node scripts/build-site.js
