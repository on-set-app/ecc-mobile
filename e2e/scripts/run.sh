#!/usr/bin/env bash
# Run the Maestro flows once per language on the booted simulator ($UDID) with the app ($APP).
# Each language gets its own folder in $OUT: screenshots, a video, JUnit reports and Maestro's
# debug output. Each flow is its own Maestro run, in the order flows/config.yaml gives, so a
# failed flow prints the screen it stopped on (the job log can be read without the artifacts),
# and the next flow and the next language still run.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
flows="$here/../flows"
status=0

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

for lang in $E2E_LANGUAGES; do
  dir="$OUT/$lang"
  mkdir -p "$dir/screens"
  echo "::group::Flows in $lang"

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
  if ! warm_driver; then
    echo "::error::Maestro's iOS driver did not start in $lang"
    status=1
    echo "::endgroup::"
    continue
  fi

  # Demo accounts from ecc-backend's seed (prisma/seed/fixtures.dev.ts). Each language applies as
  # a different talent, so the Arabic run has its own fresh application to review.
  if [ "$lang" = ar ]; then talent_email=mohamed@demo.on-set.app; talent_name="محمد"
  else talent_email=sara@demo.on-set.app; talent_name="سارة"; fi
  # Calmer screens for Maestro's settle checks (the welcome photos drift on a loop).
  xcrun simctl spawn "$UDID" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true || true

  strings=()
  while IFS= read -r -d '' arg; do strings+=("$arg"); done < <(node "$here/strings-env.mjs" "$lang"; printf '\0')
  [ "${#strings[@]}" -gt 0 ] || { echo "::error::no $lang strings"; status=1; echo "::endgroup::"; continue; }

  xcrun simctl io "$UDID" recordVideo --codec=h264 --force "$dir/video-$lang.mp4" >/dev/null 2>&1 &
  video=$!
  sleep 2

  # 05 needs 04's password and 06 needs 05's application, so their failures cascade.
  failed=()
  while IFS= read -r flow; do
    (cd "$dir/screens" && maestro --device "$UDID" test "$flows/$flow.yaml" \
      -e APP_ID="$APP_ID" -e LANG="$lang" -e CODE="$E2E_CODE" -e RUN="${GITHUB_RUN_ID:-local}${lang}" \
      -e TALENT_EMAIL="$talent_email" -e TALENT_NAME="$talent_name" \
      -e PRODUCER_EMAIL=studio@demo.on-set.app -e PASSWORD_VALUE="$E2E_PASSWORD" \
      "${strings[@]}" \
      --format junit --output "$dir/report-$flow.xml" \
      --test-output-dir "$dir/maestro/$flow" --debug-output "$dir/debug/$flow") </dev/null
    if [ $? -ne 0 ]; then
      failed+=("$flow")
      echo "::error::$flow failed in $lang"
      echo "The screen $flow stopped on:"
      maestro --device "$UDID" hierarchy 2>/dev/null </dev/null | python3 "$here/visible-text.py" || true
      python3 "$here/failed-steps.py" "$dir/maestro/$flow" "$dir/debug/$flow" || true
    fi
  done < <(sed -n '/flowsOrder:/,$p' "$flows/config.yaml" | sed -n 's/^ *- *//p')

  kill -INT "$video" 2>/dev/null; wait "$video" 2>/dev/null
  if [ "${#failed[@]}" -gt 0 ]; then
    status=1
    echo "::error::Failed in $lang: ${failed[*]}"
  else
    echo "All flows passed in $lang."
  fi
  echo "::endgroup::"
done

exit "$status"
