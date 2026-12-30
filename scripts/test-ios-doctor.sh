#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/metro-session.sh
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/derived/Build/Products/Debug-iphonesimulator/BeerPassportdevelopment.app" "$TMP/ios/BeerPassportdevelopment.xcworkspace" "$TMP/ios/Pods"
printf "fixture\n" > "$TMP/ios/Podfile.lock"
cp "$TMP/ios/Podfile.lock" "$TMP/ios/Pods/Manifest.lock"
cat > "$TMP/bin/uname" <<'EOF'
#!/usr/bin/env bash
echo Darwin
EOF
cat > "$TMP/config" <<'EOF'
EXPO_PUBLIC_API_URL=http://127.0.0.1:3000
EXPO_PUBLIC_FIREBASE_EMULATOR=http://127.0.0.1:9099
EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8
EOF
cat > "$TMP/external-config" <<'EOF'
EXPO_PUBLIC_API_URL=https://api.beer-passport.com
EXPO_PUBLIC_FIREBASE_EMULATOR=http://example.com:9099
EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8
EOF
REAL_BASH="$(command -v bash)"
REAL_NODE="$(command -v node)"
REAL_GIT="$(command -v git)"
REAL_FIND="$(command -v find)"
REAL_CMP="$(command -v cmp)"
cat > "$TMP/bin/bash" <<EOF
#!/bin/bash
if [[ "\${1:-}" == scripts/ios-dependency-preflight.sh && "\${2:-}" == signature ]]; then echo fixture-native-signature; else exec "$REAL_BASH" "\$@"; fi
EOF
cat > "$TMP/bin/node" <<EOF
#!/usr/bin/env bash
if [[ "\${1:-}" == --version ]]; then echo "\${DOCTOR_NODE_VERSION:-v24.22.1}"; else exec "$REAL_NODE" "\$@"; fi
EOF
cat > "$TMP/bin/npm" <<'EOF'
#!/usr/bin/env bash
if [[ "${1:-}" == --version ]]; then echo "${DOCTOR_NPM_VERSION:-10.9.4}"; else exit 2; fi
EOF
cat > "$TMP/bin/git" <<'EOF'
#!/usr/bin/env bash
case "$*" in
  "branch --show-current") case "${DOCTOR_CASE:-}" in wrong-checkout) echo main ;; base-branch) echo release/2.0 ;; *) echo codex/test-doctor ;; esac ;;
  "show-ref --verify --quiet refs/remotes/origin/release/2.0") exit 0 ;;
  "merge-base --is-ancestor origin/release/2.0 HEAD") [[ "${DOCTOR_CASE:-}" == wrong-base || "${DOCTOR_CASE:-}" == wrong-checkout ]] && exit 1 || exit 0 ;;
  *) exec "${REAL_GIT:?}" "$@" ;;
esac
EOF
cat > "$TMP/bin/docker" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == denied ]]; then echo "permission denied connecting to daemon" >&2; exit 1; fi
if [[ "${DOCTOR_CASE:-}" == stopped-docker ]]; then echo "Cannot connect to the Docker daemon" >&2; exit 1; fi
case "$*" in
  "context show") echo default ;;
  "info --format {{.ServerVersion}}") echo 27.0.0 ;;
  "compose version --short") echo 2.39.0 ;;
  *"service=postgres"*) [[ "${DOCTOR_CASE:-}" == postgres-stopped ]] || echo pg-test ;;
  "inspect "*) echo "${DOCTOR_PG_STATE:-healthy}" ;;
  "exec "*) [[ "${DOCTOR_PG_READY:-false}" == true ]] ;;
  *) exit 1 ;;
esac
EOF
cat > "$TMP/bin/curl" <<'EOF'
#!/usr/bin/env bash
[[ -z "${DOCTOR_CURL_LOG:-}" ]] || echo "$*" >> "$DOCTOR_CURL_LOG"
if [[ "$*" == *"127.0.0.1:3000"* ]]; then
  case "${DOCTOR_CASE:-}" in
    api-stopped) echo "curl: (7) Failed to connect: Connection refused" >&2; echo __DOCTOR_HTTP__000; exit 7 ;;
    api-denied) echo "curl: (7) Operation not permitted" >&2; echo __DOCTOR_HTTP__000; exit 7 ;;
    api-timeout) echo "curl: (28) Operation timed out" >&2; echo __DOCTOR_HTTP__000; exit 28 ;;
    api-ambiguous) echo "curl: (7) Could not resolve host" >&2; echo __DOCTOR_HTTP__000; exit 6 ;;
    api-unhealthy) echo __DOCTOR_HTTP__503; exit 0 ;;
    *) echo __DOCTOR_HTTP__200; exit 0 ;;
  esac
fi
if [[ "$*" == *"127.0.0.1:9099"* ]]; then
  case "${DOCTOR_CASE:-}" in
    auth-stopped) echo "curl: (7) Failed to connect: Connection refused" >&2; echo __DOCTOR_HTTP__000; exit 7 ;;
    auth-denied) echo "curl: (7) Permission denied" >&2; echo __DOCTOR_HTTP__000; exit 7 ;;
    auth-timeout) echo "curl: (28) Operation timed out" >&2; echo __DOCTOR_HTTP__000; exit 28 ;;
    auth-ambiguous) echo "curl: (7) Could not resolve host" >&2; echo __DOCTOR_HTTP__000; exit 6 ;;
    auth-unhealthy) echo __DOCTOR_HTTP__503; exit 0 ;;
    *) echo __DOCTOR_HTTP__200; exit 0 ;;
  esac
fi
if [[ "$*" == *"%{http_code}"* ]]; then echo __DOCTOR_HTTP__200; exit 0; fi
echo packager-status:running
EOF
cat > "$TMP/bin/lsof" <<EOF
#!/usr/bin/env bash
if [[ "\${DOCTOR_CASE:-}" == metro-stopped ]]; then exit 0; fi
if [[ "\${DOCTOR_CASE:-}" == denied-metro ]]; then echo "Permission denied" >&2; exit 1; fi
if [[ "\$*" == *-t* ]]; then echo 4567; else echo n"$PWD"; fi
EOF
cat > "$TMP/bin/ps" <<'EOF'
#!/usr/bin/env bash
echo 'Mon Jun 22 10:11:12 2026'
EOF
cat > "$TMP/bin/xcrun" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == denied-simulator ]]; then echo "Operation not permitted" >&2; exit 1; fi
if [[ "${DOCTOR_CASE:-}" == missing-runtime ]]; then echo "iOS runtime is not installed" >&2; exit 1; fi
if [[ "${1:-}" == simctl && "${2:-}" == list ]]; then
  if [[ "${DOCTOR_CASE:-}" == duplicate-simulators ]]; then
    echo '{"devices":{"iOS":[{"name":"iPhone 18 Pro Max","udid":"SIM-SHUTDOWN","state":"Shutdown"},{"name":"iPhone 18 Pro Max","udid":"SIM-123","state":"Booted"}]}}'
    exit 0
  fi
  echo '{"devices":{"iOS":[{"name":"iPhone 18 Pro Max","udid":"SIM-123","state":"Booted"}]}}'
  exit 0
fi
exit 0
EOF
cat > "$TMP/bin/xcodebuild" <<'EOF'
#!/usr/bin/env bash
printf 'Xcode 27.2\nBuild version 17C52\n'
EOF
cat > "$TMP/bin/find" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == missing-workspace ]]; then exit 0; fi
exec "${REAL_FIND:?}" "$@"
EOF
cat > "$TMP/bin/cmp" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == mismatched-lock ]]; then exit 1; fi
exec "${REAL_CMP:?}" "$@"
EOF
chmod +x "$TMP/bin/"*
export PATH="$TMP/bin:$PATH" NVM_DIR="$TMP/nvm" REAL_GIT REAL_FIND REAL_CMP
export IOS_DOCTOR_NATIVE_DIR="$TMP/ios" IOS_DOCTOR_CONFIG_FILE="$TMP/config" BEERPASSPORT_DERIVED_DATA="$TMP/derived" DOCTOR_CURL_LOG="$TMP/curl.log"

NATIVE_SIGNATURE="$(bash scripts/ios-dependency-preflight.sh signature)"
BUILD_SIGNATURE_INPUT="$(printf '%s\n%s\n%s\n' "$NATIVE_SIGNATURE" SIM-123 $'Xcode 27.2\nBuild version 17C52')"
BUILD_SIGNATURE="$(printf '%s' "$BUILD_SIGNATURE_INPUT" | shasum -a 256 | awk '{print $1}')"
printf '%s\n' "$BUILD_SIGNATURE" > "$TMP/derived/BeerPassport-ios-simulator.signature"

make_metro_record() {
  local path="$1" config="$2" mode="$3" account="$4" fingerprint
  fingerprint="$(metro_config_fingerprint_from_file "$config" "$mode" "$account")"
  METRO_IDENTITY='Mon Jun 22 10:11:12 2026' METRO_PID=4567 METRO_ROOT="$PWD" METRO_REVISION="$("$REAL_GIT" -C "$PWD" rev-parse HEAD)" METRO_MODE="$mode" METRO_ACCOUNT="$account" METRO_FINGERPRINT="$fingerprint" "$REAL_NODE" -e '
    const fs=require("node:fs");const r={pid:Number(process.env.METRO_PID),identity:process.env.METRO_IDENTITY,checkout:process.env.METRO_ROOT,revision:process.env.METRO_REVISION,configFingerprint:process.env.METRO_FINGERPRINT,mode:process.env.METRO_MODE,account:process.env.METRO_ACCOUNT};fs.writeFileSync(process.argv[1],JSON.stringify(r),{mode:0o600});
  ' "$path"
}

run_case() {
  local name="$1" expected="$2" expected_status="${3:-not-ok}" output="$TMP/$1.json" status=0
  DOCTOR_CASE="$name" bash scripts/ios-doctor.sh --json > "$output" || status=$?
  [[ "$status" -ne 0 ]] || { echo "$name unexpectedly reported safe reuse" >&2; return 1; }
  CASE_NAME="$name" EXPECTED="$expected" EXPECTED_STATUS="$expected_status" OUTPUT="$output" "$REAL_NODE" -e '
    const fs=require("node:fs");const report=JSON.parse(fs.readFileSync(process.env.OUTPUT,"utf8"));
    const check=report.checks.find(x=>x.name===process.env.EXPECTED);
    if(!check||(process.env.EXPECTED_STATUS==="not-ok"?check.status==="ok":check.status!==process.env.EXPECTED_STATUS))throw Error(`${process.env.CASE_NAME}: expected ${process.env.EXPECTED}=${process.env.EXPECTED_STATUS}, got ${check?.status}`);
    if(JSON.stringify(report).includes("beerpassport-b31d8")||JSON.stringify(report).includes("127.0.0.1:3000"))throw Error("configuration value leaked");
  '
}

run_healthy() {
  local output="$TMP/healthy.json" status=0
  DOCTOR_CASE=healthy DOCTOR_NODE_VERSION=v24.3.0 bash scripts/ios-doctor.sh --json > "$output" || status=$?
  [[ "$status" != 0 ]] || { cat "$output" >&2; echo "unknown Metro mode incorrectly allowed safe reuse" >&2; return 1; }
  "$REAL_NODE" - "$output" <<'NODE'
const fs = require("node:fs");
const report = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const required = ["checkout", "base", "runtime", "config", "host", "docker", "compose", "postgres", "api", "auth", "auth_emulator", "metro", "native_workspace", "native_pods", "native_build", "simulator"];
for (const name of required) {
  const check = report.checks.find((item) => item.name === name);
  if (!check || check.status !== "ok") throw new Error(`${name} should pass in healthy fixture, got ${check?.status ?? "missing"}`);
}

if ("verifiedMetroConfigFingerprint" in report) throw new Error("fingerprint must be opt-in");
if (report.environmentReady !== true) throw new Error("healthy environment fixture must report environmentReady=true");
if (report.safeToReuse !== false) throw new Error("unknown Metro mode must prevent safeToReuse=true");
if (report.authenticatedReuseReady !== false) throw new Error("unknown Metro mode must prevent authenticated reuse");
if (report.checks.find((item) => item.name === "metro_mode")?.status !== "unknown") throw new Error("mode should remain unknown without safe evidence");
NODE
}

run_owned_metro_case() {
  local name="$1" mode="$2" account="$3" record_config="$4" expected_safe="$5" expected_authenticated="$6"
  local record="$TMP/$name-metro.json" output="$TMP/$name.json" status=0
  make_metro_record "$record" "$record_config" "$mode" "$account"
  DOCTOR_CASE=duplicate-simulators IOS_DOCTOR_INCLUDE_METRO_FINGERPRINT=true BEERPASSPORT_METRO_SESSION_FILE="$record" bash scripts/ios-doctor.sh --json > "$output" || status=$?
  CASE_NAME="$name" EXPECTED_SAFE="$expected_safe" EXPECTED_AUTH="$expected_authenticated" EXPECTED_FINGERPRINT="$(metro_config_fingerprint_from_file "$record_config" "$mode" "$account")" OUTPUT="$output" "$REAL_NODE" -e '
    const fs=require("node:fs");const r=JSON.parse(fs.readFileSync(process.env.OUTPUT,"utf8"));
    const check=r.checks.find((x)=>x.name==="metro_mode");
    if(process.env.EXPECTED_SAFE==="true" ? r.verifiedMetroConfigFingerprint!==process.env.EXPECTED_FINGERPRINT : "verifiedMetroConfigFingerprint" in r) throw Error(`${process.env.CASE_NAME}: verified fingerprint mismatch or unexpected disclosure`);
    if(r.safeToReuse!==(process.env.EXPECTED_SAFE==="true"))throw Error(`${process.env.CASE_NAME}: safeToReuse=${r.safeToReuse}`);
    if(r.authenticatedReuseReady!==(process.env.EXPECTED_AUTH==="true"))throw Error(`${process.env.CASE_NAME}: authenticatedReuseReady=${r.authenticatedReuseReady}`);
    if((process.env.EXPECTED_SAFE==="true"&&check?.status!=="ok")||(process.env.EXPECTED_SAFE!=="true"&&check?.status==="ok"))throw Error(`${process.env.CASE_NAME}: unexpected Metro status ${check?.status}`);
    const sim=r.checks.find((x)=>x.name==="simulator");const build=r.checks.find((x)=>x.name==="native_build");
    if(sim?.status!=="ok"||build?.status!=="ok")throw Error(`${process.env.CASE_NAME}: duplicate-name booted simulator was not selected (${sim?.status}, ${build?.status})`);
  '
  if [[ "$expected_safe" == true ]]; then [[ "$status" == 0 ]] || { echo "$name unexpectedly failed" >&2; return 1; }
  else [[ "$status" != 0 ]] || { echo "$name unexpectedly passed" >&2; return 1; }; fi
}

BEFORE="$("$REAL_GIT" status --porcelain=v1)"
run_healthy
DOCTOR_CASE=base-branch bash scripts/ios-doctor.sh --json > "$TMP/base-branch.json" || true
"$REAL_NODE" -e 'const r=require(process.argv[1]); if(r.checks.find(x=>x.name==="checkout")?.status!=="ok") throw Error("integration branch must be accepted");' "$TMP/base-branch.json"
run_owned_metro_case normal-metro normal '' "$TMP/config" true false
run_owned_metro_case test-metro test alex "$TMP/config" true true
run_owned_metro_case changed-config normal '' "$TMP/external-config" false false
run_case denied docker denied
run_case stopped-docker docker stopped
run_case api-stopped api stopped
run_case api-denied api denied
run_case api-timeout api timeout
run_case api-ambiguous api unknown
run_case api-unhealthy api unhealthy
run_case auth-stopped auth_emulator stopped
run_case auth-denied auth_emulator denied
run_case auth-timeout auth_emulator timeout
run_case auth-ambiguous auth_emulator unknown
run_case auth-unhealthy auth_emulator unhealthy
run_case postgres-stopped postgres stopped
DOCTOR_PG_STATE=starting run_case postgres-unknown postgres unknown
DOCTOR_PG_STATE=unhealthy run_case postgres-unhealthy postgres unhealthy
run_case metro-stopped metro stopped
run_case denied-metro metro denied
run_case denied-simulator simulator denied
run_case missing-runtime simulator missing
run_case missing-workspace native_workspace missing
run_case mismatched-lock native_pods incompatible
run_case wrong-checkout checkout incompatible
run_case wrong-base base incompatible
DOCTOR_NODE_VERSION=v26.0.0 DOCTOR_NPM_VERSION=11.0.0 run_case incompatible-runtime runtime incompatible
IOS_DOCTOR_CONFIG_FILE="$TMP/not-present" run_case missing-config config missing
IOS_DOCTOR_CONFIG_FILE="$TMP/external-config" run_case external-api api unknown
IOS_DOCTOR_CONFIG_FILE="$TMP/external-config" run_case external-auth auth incompatible
if rg -q 'api\.beer-passport\.com|example\.com:9099' "$TMP/curl.log"; then echo "doctor contacted a non-local configured destination" >&2; exit 1; fi
AFTER="$("$REAL_GIT" status --porcelain=v1)"
[[ "$BEFORE" == "$AFTER" ]] || { echo "doctor changed repository state" >&2; exit 1; }
echo "iOS doctor mock scenarios passed, including duplicate simulator names, current Metro config compatibility, and separate normal/test reuse readiness."
