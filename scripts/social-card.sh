#!/usr/bin/env bash
# Renders design/social-card/social-card.html to site/social-card.jpg (1200x630, JPEG q92, 4:4:4).
# Needs Node and ImageMagick.
set -euo pipefail
cd "$(dirname "$0")/.."
quality=92 # JPEG quality the public-pages standard sets
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npx --yes playwright@1.63.0 screenshot --viewport-size="1200,630" \
  "file://$PWD/design/social-card/social-card.html" "$tmp/card.png" >/dev/null
im=magick; command -v magick >/dev/null || im=convert
"$im" "$tmp/card.png" -strip -quality "$quality" -sampling-factor 4:4:4 -interlace Plane site/social-card.jpg
