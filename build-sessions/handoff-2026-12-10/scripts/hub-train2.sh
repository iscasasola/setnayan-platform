#!/bin/bash
# Merge each PR only when EVERY check passed; migration PRs only when the pinned blob matches. bash 3.2-safe.
cd /Users/icecasasola/Documents/Claude/Projects/setnayan-platform
pin() { case "$1" in
  8900) echo "supabase/migrations/20271382929087_mfa_strong_session_guards_supplier_money.sql 6e70b34b4913dde2c2787c58e34d661402256913";;
  8942) echo "supabase/migrations/20271383856043_papic_packs_are_small_medium_large.sql 673d3760fa4d09c53226e5436066ab458b1a2183";;
  8795) echo "supabase/migrations/20271378739449_a_fraud_wipe_refreshes_the_review_stats.sql 85024ff56c48484e1865be173a584376cada6e0a";;
  *) echo "";; esac; }
state() { gh pr checks "$1" 2>/dev/null | awk -F'\t' '{print $2}' | sort | uniq -c | tr '\n' ' '; }
waitpr() { for i in $(seq 1 90); do s=$(state "$1"); if [ -n "$s" ] && ! echo "$s" | grep -qE 'pending|queued|in_progress'; then
    if echo "$s" | grep -q fail; then echo FAIL; gh pr checks "$1" | awk -F'\t' '$2=="fail"{print "   FAIL "$1" "$4}' >&2; else echo PASS; fi; return; fi; sleep 60; done; echo TIMEOUT; }
mergeit() { n=$1; h=$(gh pr view $n --json headRefOid --jq .headRefOid); p=$(pin $n)
  if [ -z "$p" ] && gh pr view $n --json files --jq '.files[].path' | grep -q '^supabase/migrations/'; then echo "#$n has a migration but no pinned GO — not merged"; return 1; fi
  if [ -n "$p" ]; then f=${p% *}; want=${p#* }; got=$(gh api "repos/iscasasola/setnayan-platform/contents/$f?ref=$h" --jq .sha); [ "$got" = "$want" ] || { echo "$(date +%H:%M) #$n BLOB MISMATCH got=$got — not merged"; return 1; }; echo "   #$n blob ok $got"; fi
  if gh pr merge $n --merge --match-head-commit $h >/dev/null 2>&1; then echo "$(date +%H:%M) #$n MERGED @ ${h:0:10}"; else echo "$(date +%H:%M) #$n merge refused ($(gh pr view $n --json mergeStateStatus --jq .mergeStateStatus))"; return 1; fi; }
for n in "$@"; do sleep 90; r=$(waitpr $n); echo "$(date +%H:%M) #$n $r"; [ "$r" = PASS ] && mergeit $n; done
echo "main now $(git ls-remote origin refs/heads/main | cut -c1-10)"
