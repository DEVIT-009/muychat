#!/usr/bin/env bash
# Lists the open items ("- [ ]") of "## Known gaps" in CLAUDE.md, grouped by
# level: [must-fix] (blocks new features), [later], [go-live].
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
items=$(awk '/^## Known gaps/{on=1;next} /^## /{on=0} on' "$root/CLAUDE.md" \
  | awk '/^- \[ \]/{if(item)print item; item=$0; next} /^- /{if(item)print item; item=""; next} item && /^  /{sub(/^ +/," "); item=item $0} END{if(item)print item}')
show() { # $1 = tag, $2 = heading
  local found; found=$(printf '%s\n' "$items" | grep -F "\`[$1]\`" | sed "s/^- \[ \] \`\[$1\]\` /- /")
  local n; n=$( [ -n "$found" ] && printf '%s\n' "$found" | wc -l | tr -d ' ' || echo 0)
  echo "$2 ($n)"; [ -n "$found" ] && printf '%s\n' "$found"; echo
}
show must-fix "MUST-FIX: fix before any new feature"
show later    "LATER: don't block; review before going live"
show go-live  "GO-LIVE: part of 'Put it online'"
untagged=$(printf '%s\n' "$items" | grep -v '`\[\(must-fix\|later\|go-live\)\]`' | grep .)
[ -n "$untagged" ] && { echo "NO LEVEL (give each one a level):"; echo "$untagged"; }
exit 0
