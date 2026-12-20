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
  "inspect "*) echo "${DOCTOR_PG_STATE:-healthy}" ;;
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
chmod +x "$TMP/bin/"*
export PATH="$TMP/bin:$PATH"
export IOS_DOCTOR_CONFIG_FILE="$TMP/config"

run_case() {
  local name="$1" expected="$2" output="$TMP/$1.json" status=0
  DOCTOR_CASE="$name" npm run --silent ios:doctor -- --json > "$output" || status=$?
  [[ "$status" -ne 0 ]] || { echo "$name unexpectedly reported safe reuse" >&2; return 1; }
  CASE_NAME="$name" EXPECTED="$expected" OUTPUT="$output" node -e '
    const fs=require("node:fs");const report=JSON.parse(fs.readFileSync(process.env.OUTPUT,"utf8"));
    const check=report.checks.find(x=>x.name===process.env.EXPECTED);
    if(!check||check.status==="ok")throw Error(`${process.env.CASE_NAME}: expected failing ${process.env.EXPECTED} check`);
    if(JSON.stringify(report).includes("beerpassport-b31d8")||JSON.stringify(report).includes("127.0.0.1:3000"))throw Error("configuration value leaked");
  '
}

BEFORE="$(git status --porcelain=v1)"
run_case denied docker
DOCTOR_API_STATUS=503 run_case unhealthy api
DOCTOR_PG_STATE=unhealthy run_case unhealthy-db postgres
run_case stale-metro metro
IOS_DOCTOR_CONFIG_FILE="$TMP/not-present" run_case missing config
AFTER="$(git status --porcelain=v1)"
[[ "$BEFORE" == "$AFTER" ]] || { echo "doctor changed repository state" >&2; exit 1; }
echo "iOS doctor mock scenarios passed: Docker denial, unhealthy API/DB report, stale Metro, missing config, redaction, nonzero exit, no repository side effects."
