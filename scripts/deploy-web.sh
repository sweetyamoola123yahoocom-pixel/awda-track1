#!/usr/bin/env bash
# Rebuilds the web test version and publishes it to GitHub Pages (gh-pages branch).
# Link: https://sweetyamoola123yahoocom-pixel.github.io/dhafra-guardians-track1/
# Run from the project folder in Git Bash:  bash scripts/deploy-web.sh
set -euo pipefail

REPO_URL="https://github.com/sweetyamoola123yahoocom-pixel/dhafra-guardians-track1.git"

rm -rf dist
npx expo export -p web
cp dist/index.html dist/404.html   # deep links (e.g. /feedback) load the app
touch dist/.nojekyll               # GitHub Pages must serve the _expo folder

NAME="$(git config user.name)"
EMAIL="$(git config user.email)"

OUT="$(mktemp -d)"
cp -r dist/. "$OUT/"
cd "$OUT"
git init -q -b gh-pages
git config user.name "$NAME"
git config user.email "$EMAIL"
git add -A
git commit -q -m "Web test version $(date -u +%Y-%m-%dT%H:%MZ)"
git push -q -f "$REPO_URL" gh-pages
echo "Published. GitHub Pages updates in about a minute."
