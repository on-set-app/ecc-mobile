#!/usr/bin/env bash
# Run Maestro flows on the booted simulator ($UDID) with the app ($APP), once per language in
# $E2E_LANGUAGES. $E2E_FLOWS names the flows (when unset: all of flows/config.yaml, in its order).
#
# Each flow starts by itself: scripts/setup.mjs first prepares what it needs on the local backend
# (accounts, an offer, a booking, a message) and names them for the flow. Each flow is its own
# Maestro run, so a failed flow prints the screen it stopped on and the next one still runs.
# A failed flow gets one clean second try: a fresh set-up (a new talent, nothing reused) and a
# fresh launch. A flow that passes only on its second try passes, and the summary names it.
#
# Each language gets its own folder in $OUT: screenshots, a video, JUnit reports and Maestro's
# debug output (the workflow keeps them only when something failed).
#
# A flow that stops the backend (flows/scripts/backend-switch.js: 39, a lost connection) gets
# scripts/backend-switch.mjs for each try: started before its set-up, stopped after Maestro, then
# the backend is made healthy again (started again if the try left it down), pass or fail.
#
# Before the first flow in each language, the app is opened once and Welcome waited for
# (flows/common/warm-up.yaml): the first launch after a boot is the slow one. It taps nothing, and
# a warm-up that fails is only a warning.
#
# Typed text that lost letters and was typed again (the shared steps' "e2e-lost-letters: <field>",
# flows/common/sign-in.yaml and after-sign-in.yaml) is a warning in the job log, one for each, and
# counted in the summary.
#
# A flow marked "# e2e: large-text" on a line of its own (40 and 41, the tours) runs a second
# time at the largest accessibility text size, with its own tries and summary row. The size is
# set just before Maestro and put back to the default straight after, pass or fail, and again
# when this script exits however it ends.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
flows="$here/../flows"
status=0

# Slower Macs (GitHub's Intel ones) get longer waits: E2E_WAIT_SCALE multiplies every `timeout:`
# in the flows. Maestro then runs a scaled copy (with ../media, which flows add photos from), so
# the flow files stay as written. A wait ends as soon as its screen shows, so a passing flow takes
# no longer; only a wait that fails takes longer to fail.
wait_scale="${E2E_WAIT_SCALE:-1}"
case "$wait_scale" in
  '' | *[!0-9]* | 0) echo "::error::E2E_WAIT_SCALE must be a whole number from 1, not '$wait_scale'"; exit 1 ;;
esac
if [ "$wait_scale" -gt 1 ]; then
  scaled="$(mktemp -d)"
  cp -R "$flows" "$scaled/"
  # Flows that pick a photo or video find it at ../media, next to the flows.
  if [ -d "$here/../media" ]; then cp -R "$here/../media" "$scaled/"; fi
  find "$scaled/flows" -name '*.yaml' -exec env WS="$wait_scale" \
    perl -pi -e 's/^(\s*timeout:\s*)(\d+)(\s*)$/$1 . ($2 * $ENV{WS}) . $3/e' {} +
  flows="$scaled/flows"
  echo "Waits in the flows: $wait_scale times as long"
fi
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"
shard="${E2E_SHARD:-$E2E_LANGUAGES}"

all_flows=$(sed -n '/flowsOrder:/,$p' "$flows/config.yaml" | sed -n 's/^ *- *//p' | tr '\n' ' ')
# Unset: every flow. Set but empty: none.
wanted="${E2E_FLOWS-$all_flows}"

# Start Maestro's XCTest driver once before the flows: the first start after a boot is the slow
# one (dyld caches, the runner's first launch). A few tries, each with the long startup timeout.
warm_driver() {
  for attempt in 1 2 3; do
    if maestro --device "$UDID" hierarchy >/dev/null 2>&1; then
      echo "Maestro driver ready (try $attempt)"
      return 0
    fi
    echo "Maestro driver not ready (try $attempt)"
    sleep 10
  done
  return 1
}

# The simulator's text size (Settings > Accessibility > Larger Text): $1 a content size such as
# large (the default) or accessibility-extra-large.
text_size() {
  xcrun simctl ui "$UDID" content_size "$1" >/dev/null 2>&1 || echo "::warning::Could not set the text size to $1"
}
trap 'text_size large' EXIT

# Opens the app once and waits for Welcome (flows/common/warm-up.yaml). $1 language.
warm_app() {
  local started=$SECONDS
  if (cd "$dir/screens" && maestro --device "$UDID" test "$flows/common/warm-up.yaml" \
      -e APP_ID="$APP_ID" -e LANG="$1" "${strings[@]}" \
      --test-output-dir "$dir/maestro/warm-up" --debug-output "$dir/debug/warm-up") \
      </dev/null >"$dir/warm-up.log" 2>&1; then
    echo "App warm-up in $1: Welcome showed after $((SECONDS - started))s"
  else
    echo "::warning::The app warm-up in $1 didn't reach Welcome ($((SECONDS - started))s); the flows go on"
    tail -n 20 "$dir/warm-up.log"
  fi
}

# Typed text that lost letters and was typed again in one try: a warning for each, and the count.
# $1 flow (its name in the log), $2 language, $3 try, then the try's Maestro folders.
lost_letters=0
count_lost_letters() {
  local name="$1" lang="$2" try="$3" field log="" d
  shift 3
  # Maestro writes the same maestro.log into more than one of a try's folders: read one of them.
  for d in "$@"; do
    log=$(find "$d" -name maestro.log 2>/dev/null | head -n 1)
    [ -n "$log" ] && break
  done
  [ -n "$log" ] || return 0
  while IFS= read -r field; do
    [ -n "$field" ] || continue
    echo "::warning::$name ($lang, try $try): typed text lost letters in the $field field and was typed again"
    lost_letters=$((lost_letters + 1))
  done < <(grep -o 'e2e-lost-letters: [a-z ]* COMPLETED' "$log" 2>/dev/null |
    sed 's/^e2e-lost-letters: //; s/ COMPLETED$//')
}

# The backend switch for one try (scripts/backend-switch.mjs). $1 its log file.
switch_port="${E2E_SWITCH_PORT:-3999}"
switch_pid=""
start_switch() {
  E2E_SWITCH_PORT="$switch_port" node "$here/backend-switch.mjs" serve >"$1" 2>&1 &
  switch_pid=$!
  for _ in $(seq 1 50); do
    curl -s -o /dev/null "http://127.0.0.1:$switch_port/" && return 0
    kill -0 "$switch_pid" 2>/dev/null || break
    sleep 0.2
  done
  echo "::warning::The backend switch did not start"
  cat "$1"
  return 1
}
# Stops the switch (which starts the backend again if it stopped it), then checks the backend is
# healthy, starting it again from the switch's record if not. $1 flow, $2 language, $3 its log.
stop_switch() {
  [ -n "$switch_pid" ] || return 0
  kill -TERM "$switch_pid" 2>/dev/null
  wait "$switch_pid" 2>/dev/null
  switch_pid=""
  if ! node "$here/backend-switch.mjs" restore; then
    echo "::error::The backend is down after $1 ($2) and could not be started again"
    cat "$3"
    return 1
  fi
}

# One try of one flow: set-up, then Maestro. $1 flow, $2 language, $3 try number, $4 text size
# (default, or large for the largest accessibility size).
run_flow() {
  local flow="$1" lang="$2" try="$3" size="${4:-default}" dir="$OUT/$2" tag="$1" screens="$OUT/$2/screens"
  # RUN names what a flow creates (02's sign-up email). A second try gets its own, or it
  # would meet the account its first try already made ("already exists"); so does the run at
  # the large text size.
  local run_id="${GITHUB_RUN_ID:-local}${lang}"
  if [ "$size" = large ]; then
    tag="$flow-large" run_id="${run_id}L" screens="$dir/screens-large"
    mkdir -p "$screens"
  fi
  [ "$try" -gt 1 ] && tag="$tag-try$try" && run_id="${run_id}t$try"
  # The set-up names its accounts and titles as NUL-separated `-e NAME=value` arguments.
  local prepared="$dir/setup-$tag.args" arg
  local prep=()
  local switch_log="$dir/backend-switch-$tag.log"
  if grep -q 'scripts/backend-switch.js' "$flows/$flow.yaml"; then
    start_switch "$switch_log" || { stop_switch "$flow" "$lang" "$switch_log"; return 1; }
  fi
  if ! E2E_SWITCH_URL="http://127.0.0.1:$switch_port" node "$here/setup.mjs" "$flow" "$lang" > "$prepared"; then
    echo "::warning::The set-up for $flow ($lang) failed"
    stop_switch "$flow" "$lang" "$switch_log"
    return 1
  fi
  while IFS= read -r -d '' arg; do [ -n "$arg" ] && prep+=("$arg"); done < <(cat "$prepared"; printf '\0')
  [ "$size" = large ] && text_size accessibility-extra-large
  # Where the backend log stands now: a failure prints what the server said from here on.
  local log_from
  log_from=$(wc -c < "${OUT:-.}/backend.log" 2>/dev/null | tr -d ' ') || log_from=0
  # DIAGNOSTIC (navtrace): the app's navigation trace, streamed during the flow (React Native
  # logs console.info at the "info" level, which `log show` does not keep) and printed after it.
  local trace_file="$dir/navtrace-$tag.log" trace_pid
  xcrun simctl spawn "$UDID" log stream --level info --style compact \
    --predicate 'subsystem == "com.facebook.react.log"' > "$trace_file" 2>/dev/null </dev/null &
  trace_pid=$!
  sleep 2
  (cd "$screens" && maestro --device "$UDID" test "$flows/$flow.yaml" \
    -e APP_ID="$APP_ID" -e LANG="$lang" -e CODE="$E2E_CODE" -e RUN="$run_id" \
    -e PRODUCER_EMAIL=studio@demo.on-set.app -e PASSWORD_VALUE="$E2E_PASSWORD" \
    ${prep[@]+"${prep[@]}"} "${strings[@]}" \
    --format junit --output "$dir/report-$tag.xml" \
    --test-output-dir "$dir/maestro/$tag" --debug-output "$dir/debug/$tag") </dev/null
  local result=$?
  kill "$trace_pid" 2>/dev/null; wait "$trace_pid" 2>/dev/null
  echo "--- navtrace, $flow ($lang, try $try) ---"
  grep -F '[navtrace] ' "$trace_file" | sed -E 's/^[0-9-]+ ([0-9:.]+).*\[navtrace\] /\1 /' | tail -n 2000 || true
  echo "--- end of navtrace ($(wc -l < "$trace_file" | tr -d " ") log lines streamed) ---"
  if [ $result -ne 0 ]; then
    echo "The screen $flow stopped on (try $try):"
    maestro --device "$UDID" hierarchy 2>/dev/null </dev/null | python3 "$here/visible-text.py" || true
    python3 "$here/failed-steps.py" "$dir/maestro/$tag" "$dir/debug/$tag" || true
    python3 "$here/backend-errors.py" "${OUT:-.}/backend.log" "${log_from:-0}" || true
  fi
  [ "$size" = large ] && text_size large
  count_lost_letters "$flow$([ "$size" = large ] && echo ' (large text)')" "$lang" "$try" "$dir/maestro/$tag" "$dir/debug/$tag"
  # The backend is healthy again before anything else runs, whatever the try did.
  stop_switch "$flow" "$lang" "$switch_log" || result=1
  return $result
}

# One flow at one text size: a try, and a second clean one if it fails; then its summary row.
# $1 flow, $2 language, $3 text size, $4 its name in the log and the summary.
try_flow() {
  local flow="$1" lang="$2" size="$3" name="$4" started=$SECONDS result took
  echo "::group::$name ($lang)"
  if run_flow "$flow" "$lang" 1 "$size"; then
    result=passed
  else
    echo "::warning::$name failed in $lang on its first try; trying once more from a clean start"
    if run_flow "$flow" "$lang" 2 "$size"; then
      result="passed on the second try"
      retried+=("$name")
    else
      result=failed
      failed+=("$name")
    fi
  fi
  took=$((SECONDS - started))
  echo "::endgroup::"
  echo "$name ($lang): $result in ${took}s"
  [ "$result" = failed ] && echo "::error::$name failed in $lang (both tries)"
  [ "$result" != passed ] && [ "$result" != failed ] && echo "::warning::$name passed in $lang only on its second try"
  echo "| $name | $lang | $result | $((took / 60))m $((took % 60))s |" >> "$summary"
}

{
  echo "### E2E flows: $shard"
  echo
  echo "| Flow | Language | Result | Time |"
  echo "|---|---|---|---|"
} >> "$summary"

for lang in $E2E_LANGUAGES; do
  dir="$OUT/$lang"
  mkdir -p "$dir/screens"
  echo "::group::Prepare the simulator in $lang"

  # Device language: the app follows it on a fresh install.
  locale=$([ "$lang" = ar ] && echo ar_EG || echo en_US)
  # The keyboard stays English in both languages: Maestro types through it, and an Arabic
  # keyboard drops Latin letters (a password came out as "2---1"). Written to the shut-down
  # device's preferences so the keyboard comes up with them, then again once it runs.
  keyboards='["en_US@sw=QWERTY;hw=Automatic"]'
  xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true
  prefs="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data/Library/Preferences/.GlobalPreferences.plist"
  if [ -f "$prefs" ]; then
    plutil -replace AppleLanguages -json "[\"$lang\"]" "$prefs" || true
    plutil -replace AppleLocale -string "$locale" "$prefs" || true
    plutil -replace AppleKeyboards -json "$keyboards" "$prefs" || true
    plutil -replace AppleKeyboardsExpanded -integer 1 "$prefs" || true
  fi
  xcrun simctl boot "$UDID" >/dev/null 2>&1 || true
  xcrun simctl bootstatus "$UDID" -b >/dev/null
  xcrun simctl spawn "$UDID" defaults write -g AppleLanguages -array "$lang"
  xcrun simctl spawn "$UDID" defaults write -g AppleLocale "$locale"
  xcrun simctl spawn "$UDID" defaults write -g AppleKeyboards -array "en_US@sw=QWERTY;hw=Automatic"
  xcrun simctl spawn "$UDID" defaults write -g AppleKeyboardsExpanded -int 1
  xcrun simctl uninstall "$UDID" "$APP_ID" >/dev/null 2>&1 || true
  xcrun simctl install "$UDID" "$APP"
  # Calmer screens for Maestro's settle checks (the welcome photos drift on a loop).
  xcrun simctl spawn "$UDID" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true || true
  if ! warm_driver; then
    echo "::error::Maestro's iOS driver did not start in $lang"
    echo "| (driver) | $lang | did not start | |" >> "$summary"
    status=1
    echo "::endgroup::"
    continue
  fi

  strings=()
  while IFS= read -r -d '' arg; do strings+=("$arg"); done < <(node "$here/strings-env.mjs" "$lang"; printf '\0')
  [ "${#strings[@]}" -gt 0 ] || { echo "::error::no $lang strings"; status=1; echo "::endgroup::"; continue; }
  warm_app "$lang"
  echo "::endgroup::"

  xcrun simctl io "$UDID" recordVideo --codec=h264 --force "$dir/video-$lang.mp4" >/dev/null 2>&1 &
  video=$!
  sleep 2

  failed=(); retried=(); lost_letters=0
  for flow in $wanted; do
    [ -f "$flows/$flow.yaml" ] || { echo "::error::No flow named $flow"; failed+=("$flow"); continue; }
    try_flow "$flow" "$lang" default "$flow"
    if grep -q '^# e2e: large-text$' "$flows/$flow.yaml"; then
      try_flow "$flow" "$lang" large "$flow (large text)"
    fi
  done

  kill -INT "$video" 2>/dev/null; wait "$video" 2>/dev/null
  if [ "$lost_letters" -gt 0 ]; then
    echo "Typed text typed again in $lang: $lost_letters time(s)"
    echo "| (typed text that lost letters, typed again) | $lang | $lost_letters time(s) | |" >> "$summary"
  fi
  if [ "${#retried[@]}" -gt 0 ]; then
    echo "Passed only on the second try in $lang: ${retried[*]}"
  fi
  if [ "${#failed[@]}" -gt 0 ]; then
    status=1
    echo "::error::Failed in $lang: ${failed[*]}"
  else
    echo "All flows passed in $lang."
  fi
done

exit "$status"
