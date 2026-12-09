#!/bin/bash
# Wait for EVERY check-run on main's tip; release only if all pass and main has not moved.
cd /Users/icecasasola/Documents/Claude/Projects/setnayan-platform
R=iscasasola/setnayan-platform
sha=$(git ls-remote origin refs/heads/main | cut -f1); echo "main tip ${sha:0:10}"
sleep 120
for i in $(seq 1 80); do
  s=$(gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq '[.check_runs[]|.conclusion // .status]|group_by(.)|map("\(.[0])=\(length)")|join(" ")')
  if ! echo "$s" | grep -qE 'in_progress|queued|pending'; then break; fi; sleep 60; done
echo "$(date +%H:%M) checks: $s"
gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq '.check_runs[]|select(.conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")|"  NOT GREEN: \(.name) \(.conclusion)"'
bad=$(gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq '[.check_runs[]|select(.conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")]|length')
now=$(git ls-remote origin refs/heads/main | cut -f1)
if [ "$bad" = 0 ] && [ "$now" = "$sha" ]; then gh workflow run deploy-prod.yml --repo $R --ref main && echo "$(date +%H:%M) deploy-prod dispatched for ${sha:0:10}"; else echo "NOT released: bad=$bad main_now=${now:0:10}"; fi
