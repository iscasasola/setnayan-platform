#!/bin/sh
# Builds index.html from src/style.css + src/body.html. Run from this folder: sh src/build.sh
set -e
{
  printf '%s\n' '<!doctype html>' '<html lang="en">' '<head>' '<meta charset="utf-8">' '<meta name="viewport" content="width=device-width, initial-scale=1">' '<title>A simpler booking fee · drawing · 9 Dec 2026</title>' '<style>'
  cat src/style.css
  printf '%s\n' '</style>' '</head>' '<body>'
  cat src/body.html
  printf '%s\n' '</body>' '</html>'
} > index.html
