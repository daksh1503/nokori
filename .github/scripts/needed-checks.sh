#!/usr/bin/env bash
# Reads the names of changed files, one on a line, and says which checks they need.
# Only what is known to be harmless is skipped; anything else needs both.
set -euo pipefail
api=false
web=false
while IFS= read -r file; do
  case "$file" in
    docs/*) ;;
    web/*) web=true ;;
    # Go code too needs the web checks: the demo in the browser is made from it.
    */*) api=true web=true ;;
    *.md) ;;
    *) api=true web=true ;;
  esac
done
echo "api=$api"
echo "web=$web"
