#!/usr/bin/env bash
# Sends wrong invite codes to one site, each on its own connection, and
# counts the answers. It only reads: a wrong code changes no invite.
#
#   scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=5 scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=0 scripts/check-invite-limit.sh <site> 3 -H 'X-Forwarded-For: 203.0.113.9'
#
# Anything after the count is handed to curl.
#
# The limit is five in any 60 seconds, so a slow run is not a failed run: a
# try let in more than a minute after the first is the limit working. The
# first version of this script counted tries and ignored the clock, took 96
# seconds over 20 requests, and reported a failure that was not one. So the
# real check is on time: six tries let in, where the first answer and the
# sixth send are less than 60 seconds apart, is a failure whatever else
# happened. EXPECT_PASS is only judged when the whole run fits in 55 seconds.
set -euo pipefail

BASE="${1:-}"
COUNT="${2:-20}"
if [ "$#" -ge 2 ]; then shift 2; else shift "$#"; fi

case "$BASE" in
  https://genius-staging.fikia.app|https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net|http://localhost:3000) ;;
  *)
    echo "Usage: $0 <site> [count] [curl options]"
    echo "The site must be staging, production's Front Door address, or http://localhost:3000."
    exit 2 ;;
esac

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

# Bash's own clock, in microseconds once the point is dropped. `date +%s%3N`
# is not safe here: on this machine it printed nanoseconds and garbage.
now_ms() { local t="${EPOCHREALTIME/[.,]/}"; echo $(( t / 1000 )); }

pass=0; app=0; edge=0; other=0
sent=(); answered=()
started="$(now_ms)"
for i in $(seq 1 "$COUNT"); do
  t_send="$(now_ms)"
  code="$(curl -s --max-time 30 -o "$body" -w '%{http_code}' -X POST "$BASE/api/invites/check" \
          -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}' "$@" || echo 000)"
  t_answer="$(now_ms)"
  if [ "$code" = "400" ]; then
    pass=$((pass + 1)); what="let in"
    sent+=("$t_send"); answered+=("$t_answer")
  elif [ "$code" = "429" ] && grep -q "rate-limited" "$body"; then
    app=$((app + 1)); what="refused by the app"
  elif [ "$code" = "429" ]; then
    edge=$((edge + 1)); what="refused by Front Door"
  else
    other=$((other + 1)); what="unexpected: $(head -c 200 "$body")"
  fi
  echo "  $i: $code $what (+$(( (t_send - started) / 1000 ))s)"
done
elapsed=$(( ($(now_ms) - started) / 1000 ))

echo "let in: $pass, refused by the app: $app, refused by Front Door: $edge, unexpected: $other, took ${elapsed}s"

if [ "$other" -ne 0 ]; then echo "FAIL: unexpected answers."; exit 1; fi

# Six let in inside one minute, measured the strict way round: from the
# moment the first was answered to the moment the sixth was sent.
for ((i = 0; i + 5 < ${#sent[@]}; i++)); do
  gap=$(( sent[i + 5] - answered[i] ))
  if [ "$gap" -lt 60000 ]; then
    echo "FAIL: six tries were let in within $(( gap / 1000 )) seconds."
    exit 1
  fi
done
echo "No six tries were let in inside any one minute."

if [ -n "${EXPECT_PASS:-}" ]; then
  if [ "$elapsed" -ge 55 ]; then
    echo "The run took ${elapsed}s, too long to judge an exact count of $EXPECT_PASS. Not judged."
  elif [ "$pass" -ne "$EXPECT_PASS" ]; then
    echo "FAIL: expected $EXPECT_PASS let in, saw $pass."
    exit 1
  fi
fi
echo "OK"
