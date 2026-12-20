#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."
SHELL_NODE_BEFORE="$(node --version 2>/dev/null || echo unavailable)"
SHELL_NPM_BEFORE="$(npm --version 2>/dev/null || echo unavailable)"
PIN_FOR_PATH="$(tr -d '[:space:]' < .nvmrc 2>/dev/null || true)"
PINNED_BIN="${NVM_DIR:-$HOME/.nvm}/versions/node/v${PIN_FOR_PATH}/bin"
if [[ -x "$PINNED_BIN/node" ]]; then PATH="$PINNED_BIN:$PATH"; export PATH; fi
JSON=false
[[ "${1:-}" == "--json" ]] && JSON=true
if [[ $# -gt 1 || ( $# -eq 1 && "$JSON" != true ) ]]; then
  echo "Usage: npm run --silent ios:doctor -- [--json]" >&2
  exit 2
fi

# This command only reads local state. In particular, it never sources .env,
# invokes launcher/preflight paths, starts services, or changes a simulator.
CHECKS='[]'
FAILURES=0
add_check() {
  local name="$1" status="$2" detail="$3" action="${4:-}"
  if [[ "$status" != "ok" ]]; then FAILURES=$((FAILURES + 1)); fi
  CHECKS="$(CHECKS="$CHECKS" NAME="$name" STATUS="$status" DETAIL="$detail" ACTION="$action" node -e 'const a=JSON.parse(process.env.CHECKS);a.push({name:process.env.NAME,status:process.env.STATUS,detail:process.env.DETAIL,...(process.env.ACTION?{action:process.env.ACTION}:{})});process.stdout.write(JSON.stringify(a))')"
}
run() { command -v "$1" >/dev/null 2>&1 && "$@" 2>/dev/null; }

ROOT="$(pwd -P)"
BRANCH="$(git branch --show-current 2>/dev/null || echo unknown)"
REV="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
BASE="${IOS_DOCTOR_EXPECTED_BASE:-release/2.0}"
if [[ "$BRANCH" == codex/* && "$REV" != unknown ]]; then
  add_check checkout ok "$ROOT ($BRANCH @ $REV; expected base $BASE)"
else add_check checkout incompatible "$ROOT ($BRANCH @ $REV; expected base $BASE)" "Use a codex/* feature branch based on $BASE."; fi
if git show-ref --verify --quiet "refs/remotes/origin/$BASE"; then
  if git merge-base --is-ancestor "origin/$BASE" HEAD; then add_check base ok "HEAD contains origin/$BASE"
  else add_check base incompatible "HEAD does not contain origin/$BASE" "Rebase this feature branch onto the verified $BASE head."; fi
else add_check base unknown "origin/$BASE is not available locally" "Fetch and verify origin/$BASE before relying on this checkout."; fi

PIN="$(tr -d '[:space:]' < .nvmrc 2>/dev/null || true)"
PINNED_BIN="${NVM_DIR:-$HOME/.nvm}/versions/node/v${PIN}/bin"
SELECTED_NODE="$(node --version 2>/dev/null || echo unavailable)"
SELECTED_NPM="$(npm --version 2>/dev/null || echo unavailable)"
SHELL_NODE="$(command -v node 2>/dev/null || echo unavailable)"
if [[ "$SELECTED_NODE" =~ ^v24\.(3|[4-9]|[1-9][0-9]) && "$SELECTED_NPM" =~ ^10\. ]]; then
  add_check runtime ok "selected $SELECTED_NODE / npm $SELECTED_NPM; shell $SHELL_NODE_BEFORE / npm $SHELL_NPM_BEFORE"
else add_check runtime incompatible "pinned Node 24.3+ / npm 10 required; selected $SELECTED_NODE / npm $SELECTED_NPM; shell $SHELL_NODE_BEFORE / npm $SHELL_NPM_BEFORE ($SHELL_NODE)" "Run nvm use with the project Node 24 toolchain."; fi

ENV_FILE="${IOS_DOCTOR_CONFIG_FILE:-$ROOT/.env}"
[[ -f "$ENV_FILE" ]] || ENV_FILE="$(git rev-parse --git-common-dir 2>/dev/null)/beerpassport-local.env"
if [[ -f "$ENV_FILE" ]]; then
  CONFIG_KEYS="$(awk -F= '/^[[:space:]]*EXPO_PUBLIC_(API_URL|FIREBASE_EMULATOR|PROJECT_ID)=/{gsub(/[[:space:]]/,"",$1);print $1}' "$ENV_FILE" | sort -u | wc -l | tr -d ' ')"
  if [[ "$CONFIG_KEYS" == 3 ]]; then add_check config ok "required local config keys present (values hidden)"
  else add_check config missing "required local config keys incomplete (values hidden)" "Add the required keys from .env.example to ignored local config."; fi
else add_check config missing "local config file missing" "Create ignored local config from .env.example."; fi

if [[ "$(uname -s)" != Darwin ]]; then
  add_check host incompatible "macOS required; current host $(uname -s)" "Run the iOS doctor on the Mac host."
else
  add_check host ok "macOS $(sw_vers -productVersion 2>/dev/null || echo unknown); Xcode $(xcodebuild -version 2>/dev/null | head -1 || echo unavailable)"
fi

DOCKER_CONTEXT="$(docker context show 2>/dev/null || true)"
DOCKER_INFO="$(docker info --format '{{.ServerVersion}}' 2>/dev/null || true)"
if [[ -n "$DOCKER_CONTEXT" && -n "$DOCKER_INFO" ]]; then add_check docker ok "context $DOCKER_CONTEXT; server $DOCKER_INFO"
elif command -v docker >/dev/null 2>&1; then add_check docker denied "Docker CLI exists but daemon identity is unavailable" "Start Docker Desktop and check access to its daemon."
else add_check docker missing "Docker CLI unavailable" "Install or expose the project Docker CLI."; fi

COMPOSE="$(docker compose version --short 2>/dev/null || true)"
if [[ -n "$COMPOSE" ]]; then add_check compose ok "Docker Compose $COMPOSE"
else add_check compose missing "Docker Compose plugin unavailable" "Enable Docker Compose v2."; fi

PG="$(docker ps --filter label=com.docker.compose.project=beerpassport-local --filter label=com.docker.compose.service=postgres --format '{{.ID}}' 2>/dev/null | head -1)"
if [[ -n "$PG" ]]; then
  PG_STATE="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$PG" 2>/dev/null || true)"
  if [[ "$PG_STATE" == healthy ]]; then add_check postgres ok "local Postgres health check confirms readiness"
  elif [[ "$PG_STATE" == unhealthy ]]; then add_check postgres unhealthy "local Postgres health check reports unhealthy" "Inspect the local Postgres container and its health check."
  elif [[ "$PG_STATE" == no-healthcheck ]]; then
    if docker exec "$PG" pg_isready -q >/dev/null 2>&1; then add_check postgres ok "local Postgres accepted a pg_isready check"
    else add_check postgres unknown "Postgres container is running but readiness could not be confirmed" "Check local Postgres readiness and rerun."; fi
  else add_check postgres unknown "Postgres readiness is ${PG_STATE:-unknown}" "Check local Postgres health and rerun."; fi
elif [[ "$DOCKER_INFO" ]]; then add_check postgres unhealthy "local Postgres container not running" "Start the local backend stack when ready to test.";
else add_check postgres unknown "Docker daemon unavailable; Postgres not inspected" "Restore Docker daemon access and rerun."; fi

API_URL="$(awk -F= '/^EXPO_PUBLIC_API_URL=/{sub(/^[^=]*=/,"");gsub(/^['"'"']|['"'"']$/ ,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
API_STATUS=""
if [[ -n "$API_URL" ]]; then API_STATUS="$(curl --silent --show-error --max-time 3 -o /dev/null -w '%{http_code}' "${API_URL%/}/health" 2>/dev/null || true)"; fi
if [[ "$API_STATUS" =~ ^2 ]]; then add_check api ok "configured API /health returned HTTP $API_STATUS (URL hidden)"
elif [[ -z "$API_STATUS" ]]; then add_check api unknown "API health endpoint could not be determined" "Check local config presence and API availability.";
else add_check api unhealthy "configured API /health returned ${API_STATUS:-no response} (URL hidden)" "Start or inspect the API configured for this checkout."; fi

PROJECT="$(awk -F= '/^EXPO_PUBLIC_PROJECT_ID=/{sub(/^[^=]*=/,"");gsub(/["'"'"'[:space:]]/,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
AUTH="$(awk -F= '/^EXPO_PUBLIC_FIREBASE_EMULATOR=/{sub(/^[^=]*=/,"");gsub(/["'"'"'[:space:]]/,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
if [[ "$PROJECT" == beerpassport-b31d8 && "$AUTH" =~ ^http://(localhost|127\.0\.0\.1):9099/?$ ]]; then add_check auth ok "local Auth Emulator configured for the expected project (values hidden)"
elif [[ -n "$PROJECT" && -n "$AUTH" ]]; then add_check auth incompatible "Auth project/emulator configuration is not the expected local test target (values hidden)" "Use the local Auth Emulator settings from .env.example.";
else add_check auth missing "Auth project or emulator setting missing (values hidden)" "Set the required Auth keys in ignored local config."; fi

METRO_PID="$(lsof -nP -t -iTCP:8081 -sTCP:LISTEN 2>/dev/null | head -1)"
if [[ -z "$METRO_PID" ]]; then add_check metro missing "no listener on port 8081" "Start Metro from this checkout when ready.";
else
  METRO_CWD="$(lsof -a -p "$METRO_PID" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1)"
  METRO_HEALTH="$(curl --silent --max-time 2 http://127.0.0.1:8081/status 2>/dev/null || true)"
  MODE="$(ps eww -p "$METRO_PID" -o command= 2>/dev/null || true)"
  if [[ "$METRO_CWD" != "$ROOT" ]]; then add_check metro incompatible "listener belongs to a different or unknown checkout; mode unknown" "Stop the unrelated Metro process before simulator reuse.";
  elif [[ "$METRO_HEALTH" != packager-status:running ]]; then add_check metro unhealthy "listener is from this checkout but Metro status is unhealthy; mode unknown" "Inspect the existing Metro process before reuse.";
  elif [[ "$MODE" == *EXPO_PUBLIC_SIMULATOR_TEST_MODE=true* ]]; then add_check metro ok "healthy Metro from this checkout; mode seeded-test (account hidden)"
  elif [[ "$MODE" == *EXPO_PUBLIC_SIMULATOR_TEST_MODE=false* ]]; then add_check metro ok "healthy Metro from this checkout; mode normal"
  else add_check metro unknown "healthy Metro from this checkout; mode unknown" "Restart Metro with the intended launcher mode before authenticated testing."; fi
fi

NATIVE="$ROOT/ios"
if [[ -d "$NATIVE" && -f "$NATIVE/Podfile.lock" && -f "$NATIVE/Pods/Manifest.lock" ]] && cmp -s "$NATIVE/Podfile.lock" "$NATIVE/Pods/Manifest.lock" && [[ -d "$NATIVE"/*.xcworkspace ]]; then
  add_check native ok "generated iOS workspace and Pods lock agree"
else add_check native incompatible "generated iOS workspace or Pods lock is missing/stale" "Review native inputs and preflight diagnostics; the doctor does not repair them."; fi

SIM="$(xcrun simctl list devices available --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{try{const a=Object.values(JSON.parse(s).devices).flat();const d=a.find(x=>x.name===(process.env.IOS_SIMULATOR_NAME||"iPhone 18 Pro Max"))||a.find(x=>x.name.startsWith("iPhone"));if(d)process.stdout.write(`${d.udid}\t${d.state}`)}catch{}})' 2>/dev/null || true)"
SIM_ID="${SIM%%$'\t'*}"; SIM_STATE="${SIM#*$'\t'}"
if [[ -z "$SIM_ID" ]]; then add_check simulator missing "no available iPhone simulator found" "Install an iOS runtime in Xcode and rerun.";
elif [[ "$SIM_STATE" != Booted ]]; then add_check simulator unhealthy "selected simulator is ${SIM_STATE:-unknown}; not booted" "Boot the selected simulator when ready to test.";
else
  APP_ID="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$NATIVE/BeerPassportdevelopment/Info.plist" 2>/dev/null || echo com.beerpassport)"
  if xcrun simctl get_app_container "$SIM_ID" "$APP_ID" app >/dev/null 2>&1; then add_check simulator ok "selected simulator is booted and BeerPassport is installed"
  else add_check simulator missing "selected simulator is booted; BeerPassport is not installed" "Install the compatible development client when ready to test."; fi
fi

if [[ "$JSON" == true ]]; then
  ROOT="$ROOT" BRANCH="$BRANCH" REV="$REV" BASE="$BASE" FAILURES="$FAILURES" CHECKS="$CHECKS" node -e 'console.log(JSON.stringify({checkout:process.env.ROOT,branch:process.env.BRANCH,revision:process.env.REV,expectedBase:process.env.BASE,checks:JSON.parse(process.env.CHECKS),safeToReuse:Number(process.env.FAILURES)===0},null,2))'
else
  CHECKS="$CHECKS" node -e 'for(const c of JSON.parse(process.env.CHECKS)) console.log(`${c.status.toUpperCase().padEnd(12)} ${c.name}: ${c.detail}${c.action?` — ${c.action}`:""}`)'
  echo "Checkout: $ROOT; branch: $BRANCH; revision: $REV; expected base: $BASE"
fi
(( FAILURES == 0 ))
