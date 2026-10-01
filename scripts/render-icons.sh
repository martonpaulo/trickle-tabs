#!/bin/sh
# Renders the extension icons in src/icons/ from design/. Needs rsvg-convert (brew install librsvg).
# 16 px has its own source, aligned to the pixel grid, so the pause bars stay readable.
set -eu
cd "$(dirname "$0")/.."
rsvg-convert --width 16 --height 16 design/icon-16.svg --output src/icons/icon-16.png
for size in 32 48 128; do
  rsvg-convert --width "$size" --height "$size" design/icon.svg --output "src/icons/icon-$size.png"
done
