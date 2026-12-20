#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"
cat > "$TMP/config" <<'EOF'
EXPO_PUBLIC_API_URL=http://127.0.0.1:3000
EXPO_PUBLIC_FIREBASE_EMULATOR=http://127.0.0.1:9099
EXPO_PUBLIC_PROJECT_ID=beerpassport-b31d8
EOF
cat > "$TMP/bin/docker" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == denied ]]; then exit 1; fi
case "$*" in
  "context show") echo default ;;
  "info --format {{.ServerVersion}}") echo 27.0.0 ;;
  "compose version --short") echo 2.39.0 ;;
  *"service=postgres"*) echo pg-test ;;
  "inspect "*) echo "${DOCTOR_PG_STATE:-no-healthcheck}" ;;
  "exec "*) [[ "${DOCTOR_PG_READY:-false}" == true ]] ;;
  *) exit 1 ;;
esac
EOF
cat > "$TMP/bin/curl" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == stale-metro && "$*" == *8081/status* ]]; then echo stopped; exit 0; fi
if [[ "$*" == *"%{http_code}"* ]]; then echo "${DOCTOR_API_STATUS:-200}"; exit 0; fi
echo packager-status:running
EOF
cat > "$TMP/bin/lsof" <<'EOF'
#!/usr/bin/env bash
if [[ "${DOCTOR_CASE:-}" == stale-metro ]]; then
  if [[ "$*" == *-t* ]]; then echo 4567; else echo n/tmp/another-checkout; fi
fi
EOF
cat > "$TMP/bin/ps" <<'EOF'
#!/usr/bin/env bash
echo EXPO_PUBLIC_SIMULATOR_TEST_MODE=false
EOF
cat > "$TMP/bin/xcrun" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
REAL_NODE="$(command -v node)"
REAL_GIT="$(command -v git)"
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
  "branch --show-current")
    [[ "${DOCTOR_CASE:-}" == wrong-checkout ]] && echo main || echo codex/test-doctor
    ;;
  "show-ref --verify --quiet refs/remotes/origin/release/2.0") exit 0 ;;
  "merge-base --is-ancestor origin/release/2.0 HEAD")
    [[ "${DOCTOR_CASE:-}" == wrong-base || "${DOCTOR_CASE:-}" == wrong-checkout ]] && exit 1
    exit 0
    ;;
  *) exec "${REAL_GIT:?}" "$@" ;;
esac
EOF
chmod +x "$TMP/bin/"*
export PATH="$TMP/bin:$PATH"
export IOS_DOCTOR_CONFIG_FILE="$TMP/config"
export NVM_DIR="$TMP/nvm"
export REAL_GIT

run_case() {
  local name="$1" expected="$2" expected_status="${3:-not-ok}" output="$TMP/$1.json" status=0
  DOCTOR_CASE="$name" bash scripts/ios-doctor.sh --json > "$output" || status=$?
  [[ "$status" -ne 0 ]] || { echo "$name unexpectedly reported safe reuse" >&2; return 1; }
  CASE_NAME="$name" EXPECTED="$expected" EXPECTED_STATUS="$expected_status" OUTPUT="$output" node -e '
    const fs=require("node:fs");const report=JSON.parse(fs.readFileSync(process.env.OUTPUT,"utf8"));
    const check=report.checks.find(x=>x.name===process.env.EXPECTED);
    if(!check||(process.env.EXPECTED_STATUS==="not-ok"?check.status==="ok":check.status!==process.env.EXPECTED_STATUS))throw Error(`${process.env.CASE_NAME}: expected ${process.env.EXPECTED}=${process.env.EXPECTED_STATUS}, got ${check?.status}`);
    if(JSON.stringify(report).includes("beerpassport-b31d8")||JSON.stringify(report).includes("127.0.0.1:3000"))throw Error("configuration value leaked");
  '
}

BEFORE="$(git status --porcelain=v1)"
run_case denied docker denied
DOCTOR_API_STATUS=503 run_case unhealthy api
DOCTOR_PG_STATE=unhealthy run_case unhealthy-db postgres unhealthy
run_case unknown-db postgres unknown
DOCTOR_PG_STATE=healthy run_case healthy-db postgres ok
run_case stale-metro metro
IOS_DOCTOR_CONFIG_FILE="$TMP/not-present" run_case missing config
run_case wrong-checkout checkout incompatible
run_case wrong-base base incompatible
DOCTOR_NODE_VERSION=v26.0.0 DOCTOR_NPM_VERSION=11.0.0 run_case incompatible-runtime runtime incompatible
AFTER="$(git status --porcelain=v1)"
[[ "$BEFORE" == "$AFTER" ]] || { echo "doctor changed repository state" >&2; exit 1; }
echo "iOS doctor mock scenarios passed: checkout/base and runtime mismatch, confirmed/unknown/unhealthy Postgres readiness, Docker denial, unhealthy API, stale Metro, missing config, redaction, nonzero exit, no repository side effects."
