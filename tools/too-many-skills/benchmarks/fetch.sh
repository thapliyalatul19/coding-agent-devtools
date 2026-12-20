#!/bin/sh
# Re-fetch the public-40 SKILL.md files pinned in public-40/sources.json and verify sha256.
# Downloads are untrusted text: written to disk and hashed, never executed.
# Usage: fetch.sh [out_dir]   (default: public-40/fetched next to this script)
here=$(cd "$(dirname "$0")" && pwd)
out=${1:-$here/public-40/fetched}
command -v python3 >/dev/null 2>&1 || { echo "fetch.sh needs python3 to read sources.json" >&2; exit 2; }
command -v curl >/dev/null 2>&1 || { echo "fetch.sh needs curl" >&2; exit 2; }
if command -v sha256sum >/dev/null 2>&1; then hasher="sha256sum"; elif command -v shasum >/dev/null 2>&1; then hasher="shasum -a 256"; else echo "need sha256sum or shasum" >&2; exit 2; fi
n=0; ok=0; total=0
list=$(python3 -I -c '
import json,sys,re
d=json.load(open(sys.argv[1],encoding="utf-8"))
for s in d["skills"]:
    if re.fullmatch(r"[a-z0-9][a-z0-9-]*",s["id"]): print(s["id"],s["raw_url"],s["sha256"])
' "$here/public-40/sources.json") || exit 2
while read -r id url want; do
  want=$(printf '%s' "$want" | tr -d '\r'); [ -n "$id" ] || continue
  total=$((total+1))
  mkdir -p "$out/$id"
  if curl -sfL --max-time 60 -A too-many-skills-fetch -o "$out/$id/SKILL.md" "$url"; then
    n=$((n+1))
    got=$($hasher "$out/$id/SKILL.md" | cut -d' ' -f1)
    if [ "$got" = "$want" ]; then ok=$((ok+1)); st="sha-ok"; else st="SHA-MISMATCH"; fi
  else st="FETCH-FAIL"; fi
  printf '%-48s %s\n' "$id" "$st"
done <<LIST
$list
LIST
echo "FETCHED $n/$total sha-ok $ok"
