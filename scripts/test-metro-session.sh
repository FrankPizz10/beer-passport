#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/.expo"
cat > "$TMP/bin/lsof" <<'EOF'
#!/usr/bin/env bash
case "${METRO_FIXTURE:-healthy}:$*" in
  denied:*-t*) echo "Operation not permitted" >&2; exit 1 ;;
  stopped:*-t*) exit 1 ;;
  many:*-t*) echo $'4567\n4568'; exit 0 ;;
  foreign:*cwd*) echo 'pcwd'; echo 'n/other/checkout'; exit 0 ;;
  *-t*) echo 4567 ;;
  *cwd*) echo 'pcwd'; echo "n${METRO_FIXTURE_ROOT:?}" ;;
  *) exit 1 ;;
esac
EOF
cat > "$TMP/bin/ps" <<'EOF'
#!/usr/bin/env bash
[[ "${METRO_FIXTURE:-healthy}" == stale ]] && exit 1
case "$*" in
  *lstart*) echo 'Mon Jun 22 10:11:12 2026' ;;
  *ppid*)
    case "${METRO_FIXTURE:-healthy}:$(echo "$*" | sed -E 's/.*-p ([0-9]+).*/\1/')" in
      competing:4567) echo 9000 ;;
      competing:9000) echo 1 ;;
      grandchild:4567) echo 4568 ;;
      grandchild:4568) echo 1000 ;;
      *:4567) echo 1000 ;;
      *) echo 1 ;;
    esac
    ;;
  *) exit 1 ;;
esac
EOF
cat > "$TMP/bin/curl" <<'EOF'
#!/usr/bin/env bash
[[ "${METRO_FIXTURE:-healthy}" == unhealthy ]] && echo down || echo packager-status:running
EOF
chmod +x "$TMP/bin/"*
export PATH="$TMP/bin:$PATH" BEERPASSPORT_METRO_SESSION_FILE="$TMP/.expo/ios-simulator-metro.json" METRO_FIXTURE_ROOT="$PWD"
source scripts/metro-session.sh
[[ "$METRO_SESSION_FILE" == "$TMP/.expo/ios-simulator-metro.json" ]] || { echo "Metro test must use its temporary ownership record" >&2; exit 1; }
fingerprint="$(EXPO_PUBLIC_API_URL=http://localhost:3000 EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8 metro_config_fingerprint)"
[[ "$fingerprint" =~ ^[a-f0-9]{64}$ ]]
! grep -q 'localhost\|beerpassport-b31d8' <<< "$fingerprint"
cat > "$TMP/config" <<'EOF'
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099
EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8
EOF
normal_config_fingerprint="$(metro_config_fingerprint_from_file "$TMP/config" normal '')"
normal_process_fingerprint="$(EXPO_PUBLIC_API_URL=http://localhost:3000 EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099 EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8 EXPO_PUBLIC_SIMULATOR_TEST_MODE=false metro_config_fingerprint)"
[[ "$normal_config_fingerprint" == "$normal_process_fingerprint" ]]
test_config_fingerprint="$(metro_config_fingerprint_from_file "$TMP/config" test alex)"
test_process_fingerprint="$(EXPO_PUBLIC_API_URL=http://localhost:3000 EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099 EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8 EXPO_PUBLIC_SIMULATOR_TEST_MODE=true EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT=alex metro_config_fingerprint)"
[[ "$test_config_fingerprint" == "$test_process_fingerprint" ]]
[[ "$normal_config_fingerprint" != "$test_config_fingerprint" ]]
login_config_fingerprint="$(metro_config_fingerprint_from_file "$TMP/config" login '')"
login_process_fingerprint="$(EXPO_PUBLIC_API_URL=http://localhost:3000 EXPO_PUBLIC_FIREBASE_EMULATOR=http://localhost:9099 EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8 EXPO_PUBLIC_SIMULATOR_TEST_MODE=false EXPO_PUBLIC_SIMULATOR_LOGIN=true metro_config_fingerprint)"
[[ "$login_config_fingerprint" == "$login_process_fingerprint" ]]
[[ "$login_config_fingerprint" != "$normal_config_fingerprint" ]]
METRO_FIXTURE=healthy metro_record 4567 normal '' "$PWD" "$fingerprint" 1000
[[ "$(node -e 'process.stdout.write((require("node:fs").statSync(process.argv[1]).mode & 0o777).toString(8))' "$METRO_SESSION_FILE")" == 600 ]]
METRO_FIXTURE=healthy metro_admit normal '' "$PWD" "$fingerprint"
[[ "$METRO_ADMITTED_PID" == 4567 ]]
METRO_FIXTURE=grandchild metro_process_is_descendant 4567 1000

rm "$METRO_SESSION_FILE"
competing_status=0
METRO_FIXTURE=competing metro_record 4567 normal '' "$PWD" "$fingerprint" 1000 >"$TMP/competing.log" 2>&1 || competing_status=$?
[[ "$competing_status" != 0 ]]
grep -q 'not the Expo process or a verified child' "$TMP/competing.log"
[[ ! -e "$METRO_SESSION_FILE" ]]
[[ "$(METRO_FIXTURE=competing metro_listener_pid)" == 4567 ]]
METRO_FIXTURE=healthy metro_record 4567 normal '' "$PWD" "$fingerprint" 1000

expect_reject() {
  local fixture="$1" mode="$2" account="$3" expected="$4"
  local output="$TMP/$fixture-$mode.log" status=0
  METRO_FIXTURE="$fixture" metro_admit "$mode" "$account" "$PWD" "$fingerprint" >"$output" 2>&1 || status=$?
  [[ "$status" != 0 ]] || { echo "$fixture/$mode unexpectedly admitted" >&2; return 1; }
  grep -Eq "$expected" "$output"
}
expect_reject healthy test alex 'mode, or account does not match'
expect_reject healthy test jamie 'mode, or account does not match'
METRO_FIXTURE=healthy metro_record 4567 test alex "$PWD" "$fingerprint" 1000
expect_reject healthy normal '' 'mode, or account does not match'
expect_reject healthy login '' 'mode, or account does not match'
expect_reject healthy test jamie 'mode, or account does not match'
expect_reject foreign normal '' 'foreign, stale, or unhealthy'
expect_reject stale normal '' 'foreign, stale, or unhealthy'
expect_reject unhealthy normal '' 'foreign, stale, or unhealthy'
expect_reject denied normal '' 'permission denied'
expect_reject many normal '' 'multiple or unrecognized'
rm "$METRO_SESSION_FILE"
expect_reject healthy normal '' 'no launcher ownership record'
METRO_FIXTURE=stopped metro_admit normal '' "$PWD" unused
echo "Metro session ownership scenarios passed."
