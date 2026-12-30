#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."
source scripts/metro-session.sh
source scripts/ios-simulator-selection.sh
VERIFY_PROJECT="${IOS_VERIFY_COMPOSE_PROJECT:-beerpassport-local}"
if [[ ! "$VERIFY_PROJECT" =~ ^beerpassport-(local|workflow-[a-z0-9-]+)$ && "$VERIFY_PROJECT" != "beerpassport-frank-$(id -u)" ]]; then
  echo "Invalid local verification Compose project" >&2; exit 2
fi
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
ENV_FAILURES=0
METRO_AUTHENTICATED_READY=false
METRO_VERIFIED_FINGERPRINT=""
add_check() {
  local name="$1" status="$2" detail="$3" action="${4:-}"
  if [[ "$status" != ok ]]; then
    FAILURES=$((FAILURES + 1))
    [[ "$name" == metro_mode ]] || ENV_FAILURES=$((ENV_FAILURES + 1))
  fi
  CHECKS="$(CHECKS="$CHECKS" NAME="$name" STATUS="$status" DETAIL="$detail" ACTION="$action" node -e 'const a=JSON.parse(process.env.CHECKS);a.push({name:process.env.NAME,status:process.env.STATUS,detail:process.env.DETAIL,...(process.env.ACTION?{action:process.env.ACTION}:{})});process.stdout.write(JSON.stringify(a))')"
}
classify_error() {
  local error
  error="$(tr '[:upper:]' '[:lower:]' <<< "${1:-}")"
  if [[ "$error" == *"permission denied"* || "$error" == *"operation not permitted"* || "$error" == *"not authorized"* ]]; then echo denied
  elif [[ "$error" == *"cannot connect"* || "$error" == *"connection refused"* || "$error" == *"daemon is not running"* || "$error" == *"service is not running"* ]]; then echo stopped
  else echo unknown; fi
}
probe_http() {
  local url="$1" timeout="$2" output
  output="$(curl --silent --show-error --max-time "$timeout" -o /dev/null -w $'\n__DOCTOR_HTTP__%{http_code}' "$url" 2>&1)"
  PROBE_EXIT=$?
  PROBE_STATUS="$(sed -n 's/^__DOCTOR_HTTP__//p' <<< "$output" | tail -1)"
  PROBE_ERROR="$(sed '/^__DOCTOR_HTTP__/d' <<< "$output")"
}
classify_probe() {
  local error
  error="$(tr '[:upper:]' '[:lower:]' <<< "${PROBE_ERROR:-}")"
  if [[ "$error" == *"permission denied"* || "$error" == *"operation not permitted"* ]]; then echo denied
  elif [[ "$error" == *"connection refused"* ]]; then echo stopped
  elif [[ "$PROBE_EXIT" == 28 || "$error" == *"timed out"* || "$error" == *"timeout was reached"* ]]; then echo timeout
  elif [[ "$PROBE_EXIT" == 0 && "$PROBE_STATUS" =~ ^2[0-9][0-9]$ ]]; then echo ok
  elif [[ "$PROBE_STATUS" =~ ^[1-5][0-9][0-9]$ ]]; then echo unhealthy
  else echo unknown; fi
}

ROOT="$(pwd -P)"
BRANCH="$(git branch --show-current 2>/dev/null || echo unknown)"
REV="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
BASE="${IOS_DOCTOR_EXPECTED_BASE:-release/2.0}"
if [[ ( "$BRANCH" == "$BASE" || "$BRANCH" == codex/* ) && "$REV" != unknown ]]; then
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
elif ! command -v xcodebuild >/dev/null 2>&1; then
  add_check host missing "Xcode command line tools are not installed" "Install Xcode and its command line tools."
else
  XCODE_HOST_VERSION="$(xcodebuild -version 2>/dev/null)"; XCODE_HOST_STATUS=$?
  if [[ "$XCODE_HOST_STATUS" == 0 && -n "$XCODE_HOST_VERSION" ]]; then add_check host ok "macOS $(sw_vers -productVersion 2>/dev/null || echo unknown); Xcode $(head -1 <<< "$XCODE_HOST_VERSION")"
  else add_check host unknown "Xcode installation state could not be established" "Check Xcode command line tools and rerun."; fi
fi

DOCKER_STATE=unknown
if ! command -v docker >/dev/null 2>&1; then
  DOCKER_STATE=missing
  add_check docker missing "Docker CLI is not installed" "Install Docker Desktop and its CLI."
else
  DOCKER_CONTEXT="$(docker context show 2>&1)"; CONTEXT_STATUS=$?
  DOCKER_INFO="$(docker info --format '{{.ServerVersion}}' 2>&1)"; INFO_STATUS=$?
  if [[ "$CONTEXT_STATUS" == 0 && "$INFO_STATUS" == 0 && -n "$DOCKER_CONTEXT" && -n "$DOCKER_INFO" ]]; then
    DOCKER_STATE=ok
    add_check docker ok "context $DOCKER_CONTEXT; server $DOCKER_INFO"
  else
    DOCKER_STATE="$(classify_error "$DOCKER_CONTEXT $DOCKER_INFO")"
    add_check docker "$DOCKER_STATE" "Docker daemon state is $DOCKER_STATE" "Check Docker Desktop availability and access."
  fi
fi

if [[ "$DOCKER_STATE" == missing ]]; then
  add_check compose missing "Docker Compose is unavailable because Docker CLI is missing" "Install Docker Desktop and its CLI."
else
  COMPOSE="$(docker compose version --short 2>&1)"; COMPOSE_STATUS=$?
  if [[ "$COMPOSE_STATUS" == 0 && -n "$COMPOSE" ]]; then add_check compose ok "Docker Compose $COMPOSE"
  elif [[ "$COMPOSE" == *"not a docker command"* || "$COMPOSE" == *"unknown command"* ]]; then add_check compose missing "Docker Compose plugin is not installed" "Enable Docker Compose v2."
  else COMPOSE_STATE="$(classify_error "$COMPOSE")"; add_check compose "$COMPOSE_STATE" "Docker Compose state is $COMPOSE_STATE" "Check Docker Compose installation and access."; fi
fi

PG=""
PG_LIST_STATUS=0; PG_LIST_ERROR=""
if [[ "$DOCKER_STATE" == ok ]]; then
  PG_LIST_OUTPUT="$(docker ps --filter "label=com.docker.compose.project=$VERIFY_PROJECT" --filter label=com.docker.compose.service=postgres --format '{{.ID}}' 2>&1)"; PG_LIST_STATUS=$?
  if [[ "$PG_LIST_STATUS" == 0 ]]; then PG="$(head -1 <<< "$PG_LIST_OUTPUT")"; else PG_LIST_ERROR="$PG_LIST_OUTPUT"; fi
fi
if [[ -n "$PG" ]]; then
  PG_STATE="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$PG" 2>/dev/null || true)"
  if [[ "$PG_STATE" == healthy ]]; then add_check postgres ok "local Postgres health check confirms readiness"
  elif [[ "$PG_STATE" == unhealthy ]]; then add_check postgres unhealthy "local Postgres health check reports unhealthy" "Inspect the local Postgres container and its health check."
  elif [[ "$PG_STATE" == no-healthcheck ]]; then
    if docker exec "$PG" pg_isready -q >/dev/null 2>&1; then add_check postgres ok "local Postgres accepted a pg_isready check"
    else add_check postgres unknown "Postgres container is running but readiness could not be confirmed" "Check local Postgres readiness and rerun."; fi
  else add_check postgres unknown "Postgres readiness is ${PG_STATE:-unknown}" "Check local Postgres health and rerun."; fi
elif [[ "$PG_LIST_STATUS" != 0 ]]; then PG_LIST_STATE="$(classify_error "$PG_LIST_ERROR")"; add_check postgres "$PG_LIST_STATE" "Postgres container state is $PG_LIST_STATE" "Check Docker access and the local Postgres service."
elif [[ "$DOCKER_STATE" == ok ]]; then add_check postgres stopped "local Postgres container is not running" "Start the local backend stack when ready to test."
else add_check postgres unknown "Postgres readiness could not be checked because Docker is $DOCKER_STATE" "Restore Docker availability and rerun."; fi

API_URL="$(awk -F= '/^EXPO_PUBLIC_API_URL=/{sub(/^[^=]*=/,"");gsub(/^['"'"']|['"'"']$/ ,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1):3000/?$ ]]; then
  if ! command -v curl >/dev/null 2>&1; then add_check api missing "curl is not installed; local API health cannot be checked" "Install the project host command line tools."
  else
  probe_http "${API_URL%/}/health" 3
  API_PROBE_STATE="$(classify_probe)"
  case "$API_PROBE_STATE" in
    ok) add_check api ok "local API /health returned HTTP $PROBE_STATUS" ;;
    stopped) add_check api stopped "connection to the local API was refused" "Check local API state using scoped read-only diagnostics." ;;
    denied) add_check api denied "permission denied while probing the local API" "Check local network permissions using scoped read-only diagnostics." ;;
    timeout) add_check api timeout "local API probe timed out" "Check local API state and network access using scoped read-only diagnostics." ;;
    unhealthy) add_check api unhealthy "local API /health returned HTTP $PROBE_STATUS" "Inspect the local API health." ;;
    *) add_check api unknown "local API probe returned ambiguous evidence (HTTP ${PROBE_STATUS:-unknown})" "Check local API state using scoped read-only diagnostics." ;;
  esac
  fi
else add_check api unknown "API probe skipped because the configured destination is not an approved local development URL" "Configure the local API URL before testing."; fi

PROJECT="$(awk -F= '/^EXPO_PUBLIC_PROJECT_ID=/{sub(/^[^=]*=/,"");gsub(/["'"'"'[:space:]]/,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
AUTH="$(awk -F= '/^EXPO_PUBLIC_FIREBASE_EMULATOR=/{sub(/^[^=]*=/,"");gsub(/["'"'"'[:space:]]/,"");print;exit}' "$ENV_FILE" 2>/dev/null || true)"
if [[ "$PROJECT" == beerpassport-b31d8 && "$AUTH" =~ ^http://(localhost|127\.0\.0\.1):9099/?$ ]]; then
  add_check auth ok "local Auth Emulator configuration is valid (values hidden)"
  if ! command -v curl >/dev/null 2>&1; then add_check auth_emulator missing "curl is not installed; local Auth Emulator availability cannot be checked" "Install the project host command line tools."
  else
  probe_http "${AUTH%/}/emulator/v1/projects/$PROJECT/config" 2
  AUTH_PROBE_STATE="$(classify_probe)"
  case "$AUTH_PROBE_STATE" in
    ok) add_check auth_emulator ok "local Auth Emulator config endpoint is responding" ;;
    stopped) add_check auth_emulator stopped "connection to the local Auth Emulator was refused" "Check local Auth Emulator state using scoped read-only diagnostics." ;;
    denied) add_check auth_emulator denied "permission denied while probing the local Auth Emulator" "Check local network permissions using scoped read-only diagnostics." ;;
    timeout) add_check auth_emulator timeout "local Auth Emulator probe timed out" "Check local Auth Emulator state and network access using scoped read-only diagnostics." ;;
    unhealthy) add_check auth_emulator unhealthy "local Auth Emulator config endpoint returned HTTP $PROBE_STATUS" "Inspect the local Auth Emulator." ;;
    *) add_check auth_emulator unknown "local Auth Emulator probe returned ambiguous evidence (HTTP ${PROBE_STATUS:-unknown})" "Check local Auth Emulator state using scoped read-only diagnostics." ;;
  esac
  fi
elif [[ -n "$PROJECT" && -n "$AUTH" ]]; then
  add_check auth incompatible "Auth Emulator configuration is not the expected local development target (values hidden)" "Use local Auth Emulator settings from .env.example."
  add_check auth_emulator unknown "availability probe skipped because local destination validation failed" "Correct local Auth Emulator configuration before testing."
else
  add_check auth missing "Auth project or emulator setting missing (values hidden)" "Set required Auth keys in ignored local config."
  add_check auth_emulator unknown "availability probe skipped because configuration is incomplete" "Set required local Auth configuration before testing."
fi

if ! command -v lsof >/dev/null 2>&1; then
  add_check metro missing "lsof is not installed; Metro ownership cannot be checked" "Install the macOS command line tools."
else
  METRO_PID="$(metro_listener_pid)"
  if [[ "$METRO_PID" == denied ]]; then add_check metro denied "permission denied while checking the Metro listener" "Check process inspection permissions."
  elif [[ "$METRO_PID" == stopped ]]; then add_check metro stopped "no Metro listener on port $METRO_PORT" "Start Metro from this checkout when ready."
  elif [[ "$METRO_PID" == unknown ]]; then add_check metro unknown "Metro listener count or state could not be established" "Check Metro listener access and rerun."
  else
    METRO_CWD_OUTPUT="$(lsof -a -p "$METRO_PID" -d cwd -Fn 2>&1)"; METRO_CWD_STATUS=$?
    if [[ "$METRO_CWD_STATUS" != 0 && ( "$METRO_CWD_OUTPUT" == *"Permission denied"* || "$METRO_CWD_OUTPUT" == *"Operation not permitted"* ) ]]; then
      add_check metro denied "permission denied while checking the Metro process checkout" "Check process inspection permissions."
      METRO_CWD=""
    else METRO_CWD="$(sed -n 's/^n//p' <<< "$METRO_CWD_OUTPUT" | head -1)"; fi
    METRO_HEALTH="$(curl --silent --max-time 2 "http://127.0.0.1:$METRO_PORT/status" 2>/dev/null || true)"
    if [[ "$METRO_CWD_STATUS" != 0 && ( "$METRO_CWD_OUTPUT" == *"Permission denied"* || "$METRO_CWD_OUTPUT" == *"Operation not permitted"* ) ]]; then :
    elif [[ "$METRO_CWD" != "$ROOT" ]]; then add_check metro incompatible "listener belongs to a different or unknown checkout" "Stop the unrelated Metro process before reuse."
    elif [[ "$METRO_HEALTH" != packager-status:running ]]; then add_check metro unhealthy "listener is from this checkout but Metro status is unhealthy" "Inspect the existing Metro process before reuse."
    else
      add_check metro ok "healthy Metro from this checkout"
      METRO_IDENTITY="$(ps -p "$METRO_PID" -o lstart= 2>/dev/null | sed 's/^[[:space:]]*//;s/[[:space:]]\+/ /g')"
      METRO_RECORD="$(METRO_SESSION_FILE="$METRO_SESSION_FILE" node -e 'try{process.stdout.write(JSON.stringify(require(process.env.METRO_SESSION_FILE)))}catch{process.exit(1)}' 2>/dev/null || true)"
      METRO_MODE_ACCOUNT="$(METRO_RECORD="$METRO_RECORD" node -e 'try{const r=JSON.parse(process.env.METRO_RECORD);process.stdout.write(`${r.mode}\t${r.account}`)}catch{process.exit(1)}' 2>/dev/null || true)"
      IFS=$'\t' read -r METRO_RECORD_MODE METRO_RECORD_ACCOUNT <<< "$METRO_MODE_ACCOUNT"
      METRO_EXPECTED_FINGERPRINT=""
      if [[ -n "$METRO_RECORD_MODE" && -f "$ENV_FILE" ]]; then METRO_EXPECTED_FINGERPRINT="$(metro_config_fingerprint_from_file "$ENV_FILE" "$METRO_RECORD_MODE" "$METRO_RECORD_ACCOUNT" 2>/dev/null || true)"; fi
      if [[ -n "$METRO_RECORD" && -n "$METRO_EXPECTED_FINGERPRINT" ]] && metro_record_matches "$METRO_RECORD" "$METRO_PID" "$METRO_IDENTITY" "$ROOT" "$METRO_EXPECTED_FINGERPRINT" "$METRO_RECORD_MODE" "$METRO_RECORD_ACCOUNT"; then
        METRO_VERIFIED_FINGERPRINT="$METRO_EXPECTED_FINGERPRINT"
        METRO_VERIFIED_MODE="$METRO_RECORD_MODE"
        METRO_VERIFIED_ACCOUNT="$METRO_RECORD_ACCOUNT"
        METRO_MODE_LABEL="$METRO_RECORD_MODE${METRO_RECORD_ACCOUNT:+ ($METRO_RECORD_ACCOUNT)}"
        [[ "$METRO_RECORD_MODE" != test ]] || METRO_AUTHENTICATED_READY=true
        add_check metro_mode ok "launcher ownership record matches current local config and live process; mode $METRO_MODE_LABEL"
      else add_check metro_mode unknown "Metro mode/config ownership cannot be verified from a matching launcher record" "Stop Metro and relaunch with the intended simulator command."; fi
    fi
  fi
fi

NATIVE="${IOS_DOCTOR_NATIVE_DIR:-$ROOT/ios}"
WORKSPACE="$(find "$NATIVE" -maxdepth 1 -type d -name '*.xcworkspace' -print -quit)"
if [[ -z "$WORKSPACE" ]]; then
  add_check native_workspace missing "generated iOS workspace is missing" "Generate the native workspace using the project workflow when ready."
  WORKSPACE_SCHEME=""
else
  WORKSPACE_SCHEME="$(basename "$WORKSPACE" .xcworkspace)"
  add_check native_workspace ok "generated workspace $WORKSPACE_SCHEME is present"
fi
if [[ -f "$NATIVE/Podfile.lock" && -f "$NATIVE/Pods/Manifest.lock" ]]; then
  if cmp -s "$NATIVE/Podfile.lock" "$NATIVE/Pods/Manifest.lock"; then add_check native_pods ok "Podfile.lock matches Pods/Manifest.lock"
  else add_check native_pods incompatible "Podfile.lock and Pods/Manifest.lock differ" "Review CocoaPods synchronization before building."; fi
else add_check native_pods unknown "Pod lock synchronization cannot be verified" "Check the generated iOS Pods state."; fi

SIM_ID=""; SIM_STATE="unknown"
if ! command -v xcrun >/dev/null 2>&1; then
  add_check simulator missing "Xcode command line tools (xcrun) are not installed" "Install Xcode and its command line tools."
else
  SIM_LIST="$(xcrun simctl list devices available --json 2>&1)"; SIM_LIST_STATUS=$?
  if [[ "$SIM_LIST_STATUS" != 0 ]]; then
    SIM_ERROR_STATE="$(classify_error "$SIM_LIST")"
    if [[ "$SIM_ERROR_STATE" == unknown && "$SIM_LIST" == *"runtime"* && ( "$SIM_LIST" == *"not available"* || "$SIM_LIST" == *"not installed"* ) ]]; then SIM_ERROR_STATE=missing; fi
    add_check simulator "$SIM_ERROR_STATE" "CoreSimulator device inventory is $SIM_ERROR_STATE" "Check Xcode runtime installation and simulator access."
  else
    SIMULATOR_NAME="${IOS_SIMULATOR_NAME:-iPhone 18 Pro Max}"
    SIMULATOR_EXPLICIT="${IOS_SIMULATOR_NAME:+true}"
    SIM="$(select_ios_simulator "$SIM_LIST" "$SIMULATOR_NAME" "$SIMULATOR_EXPLICIT" "${IOS_SIMULATOR_UDID:-}")"
    IFS=$'\t' read -r SIM_ID SIM_STATE SIM_DEVICE_NAME <<< "$SIM"
    if [[ "$SIM" == __INVALID_JSON__ ]]; then add_check simulator unknown "CoreSimulator returned an unreadable device inventory" "Check CoreSimulator access and rerun."
    elif [[ "$SIM" == __NO_DEVICE__ || -z "$SIM_ID" ]]; then add_check simulator missing "no available iPhone simulator found" "Install an iOS runtime and an iPhone simulator in Xcode."
    elif [[ "$SIM_STATE" != Booted ]]; then add_check simulator stopped "selected iPhone simulator is not booted" "Boot the selected simulator when ready to test."
    else
      APP_RESULT="$(xcrun simctl get_app_container "$SIM_ID" com.beerpassport app 2>&1)"; APP_STATUS=$?
      if [[ "$APP_STATUS" == 0 ]]; then add_check simulator ok "selected simulator is booted and BeerPassport is installed"
      elif [[ "$APP_RESULT" == *"Operation not permitted"* || "$APP_RESULT" == *"Permission denied"* ]]; then add_check simulator denied "permission denied while checking the installed app" "Check CoreSimulator access permissions."
      elif [[ "$APP_RESULT" == *"not installed"* || "$APP_RESULT" == *"No such file"* ]]; then add_check simulator missing "selected simulator is booted; BeerPassport development app is not installed" "Install the compatible development client when ready to test."
      elif [[ "$APP_RESULT" == *"not running"* || "$APP_RESULT" == *"connection refused"* ]]; then add_check simulator stopped "CoreSimulator service is not responding" "Check CoreSimulator service availability."
      else add_check simulator unknown "installed app readiness could not be established" "Check CoreSimulator diagnostics and rerun."; fi
    fi
  fi
fi

if [[ -z "$WORKSPACE" ]]; then
  add_check native_build unknown "cached build compatibility cannot be established without a workspace" "Restore generated native inputs before checking cached builds."
elif [[ -z "$SIM_ID" ]]; then
  add_check native_build unknown "cached build compatibility cannot be established without a selected simulator" "Check simulator availability before relying on the cached build."
elif ! command -v xcodebuild >/dev/null 2>&1; then
  add_check native_build missing "xcodebuild is not installed; cached build compatibility cannot be checked" "Install Xcode."
else
  DERIVED_DATA_PATH="$(ios_derived_data_path "$SIM_ID")"
  APP_PATH="$DERIVED_DATA_PATH/Build/Products/Debug-iphonesimulator/${WORKSPACE_SCHEME}.app"
  NATIVE_SIGNATURE="$(bash scripts/ios-dependency-preflight.sh signature 2>/dev/null)"; SIGNATURE_STATUS=$?
  XCODE_VERSION="$(xcodebuild -version 2>/dev/null)"; XCODE_STATUS=$?
  if [[ "$SIGNATURE_STATUS" != 0 || "$XCODE_STATUS" != 0 || -z "$NATIVE_SIGNATURE" || -z "$XCODE_VERSION" ]]; then
    add_check native_build unknown "native inputs or Xcode version could not be fingerprinted" "Check read-only native signature diagnostics."
  else
    BUILD_SIGNATURE_INPUT="$(printf '%s\n%s\n%s\n' "$NATIVE_SIGNATURE" "$SIM_ID" "$XCODE_VERSION")"
    EXPECTED_BUILD_SIGNATURE="$(printf '%s' "$BUILD_SIGNATURE_INPUT" | shasum -a 256 | awk '{print $1}')"
    SIGNATURE_FILE="$DERIVED_DATA_PATH/BeerPassport-ios-simulator.signature"
    if [[ ! -d "$APP_PATH" || ! -f "$SIGNATURE_FILE" ]]; then add_check native_build missing "no signed cached simulator build exists for the selected native inputs" "Build the development app using the approved simulator workflow when ready."
    elif [[ "$(<"$SIGNATURE_FILE")" == "$EXPECTED_BUILD_SIGNATURE" ]]; then add_check native_build ok "cached simulator build signature matches current native inputs, Xcode, and device"
    else add_check native_build incompatible "cached simulator build signature does not match current native inputs, Xcode, and device" "Rebuild through the approved simulator workflow before reuse."; fi
  fi
fi

if [[ "$JSON" == true ]]; then
  ROOT="$ROOT" BRANCH="$BRANCH" REV="$REV" BASE="$BASE" FAILURES="$FAILURES" ENV_FAILURES="$ENV_FAILURES" CHECKS="$CHECKS" METRO_AUTHENTICATED_READY="$METRO_AUTHENTICATED_READY" METRO_VERIFIED_FINGERPRINT="$METRO_VERIFIED_FINGERPRINT" METRO_VERIFIED_MODE="${METRO_VERIFIED_MODE:-}" METRO_VERIFIED_ACCOUNT="${METRO_VERIFIED_ACCOUNT:-}" node -e 'console.log(JSON.stringify({checkout:process.env.ROOT,branch:process.env.BRANCH,revision:process.env.REV,expectedBase:process.env.BASE,...(process.env.IOS_DOCTOR_INCLUDE_METRO_FINGERPRINT==="true"&&process.env.METRO_VERIFIED_FINGERPRINT?{verifiedMetroConfigFingerprint:process.env.METRO_VERIFIED_FINGERPRINT,verifiedMetroMode:process.env.METRO_VERIFIED_MODE,verifiedMetroAccount:process.env.METRO_VERIFIED_ACCOUNT}:{}),checks:JSON.parse(process.env.CHECKS),environmentReady:Number(process.env.ENV_FAILURES)===0,safeToReuse:Number(process.env.FAILURES)===0,authenticatedReuseReady:Number(process.env.FAILURES)===0&&process.env.METRO_AUTHENTICATED_READY==="true"},null,2))'
else
  CHECKS="$CHECKS" node -e 'for(const c of JSON.parse(process.env.CHECKS)) console.log(`${c.status.toUpperCase().padEnd(12)} ${c.name}: ${c.detail}${c.action?` — ${c.action}`:""}`)'
  echo "Checkout: $ROOT; branch: $BRANCH; revision: $REV; expected base: $BASE"
fi
(( FAILURES == 0 ))
