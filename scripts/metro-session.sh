#!/usr/bin/env bash
# Private, ignored metadata for Metro started by ios-simulator.sh. Values from
# Expo's public configuration are represented only by a SHA-256 fingerprint.
METRO_SESSION_FILE="${BEERPASSPORT_METRO_SESSION_FILE:-$PWD/.expo/ios-simulator-metro.json}"

metro_config_fingerprint() {
  node -e '
    const { createHash } = require("node:crypto");
    const values = Object.keys(process.env).filter((key) => key.startsWith("EXPO_PUBLIC_")).sort().map((key) => [key, process.env[key]]);
    process.stdout.write(createHash("sha256").update(JSON.stringify(values)).digest("hex"));
  '
}

metro_config_fingerprint_from_file() {
  local config_file="$1" mode="$2" account="$3"
  METRO_CONFIG_FILE="$config_file" METRO_MODE="$mode" METRO_ACCOUNT="$account" node -e '
    const fs = require("node:fs");
    const { createHash } = require("node:crypto");
    if (process.env.METRO_MODE !== "normal" && process.env.METRO_MODE !== "test") process.exit(2);
    if ((process.env.METRO_MODE === "normal" && process.env.METRO_ACCOUNT !== "") || (process.env.METRO_MODE === "test" && !["alex", "jamie", "casey", "riley"].includes(process.env.METRO_ACCOUNT))) process.exit(2);
    const values = {};
    for (const line of fs.readFileSync(process.env.METRO_CONFIG_FILE, "utf8").split(/\r?\n/)) {
      const index = line.indexOf("=");
      if (index < 0) continue;
      const key = line.slice(0, index);
      let value = line.slice(index + 1).replace(/\r$/, "");
      if (!key.startsWith("EXPO_PUBLIC_")) continue;
      if (value[0] === "\"" || value[0] === String.fromCharCode(39)) value = value.slice(1);
      if (value.endsWith("\"") || value.endsWith(String.fromCharCode(39))) value = value.slice(0, -1);
      values[key] = value;
    }
    if (!values.EXPO_PUBLIC_PROJECT_ID) values.EXPO_PUBLIC_PROJECT_ID = require("./.firebaserc").projects.default;
    values.EXPO_PUBLIC_SIMULATOR_TEST_MODE = String(process.env.METRO_MODE === "test");
    if (process.env.METRO_MODE === "test") values.EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT = process.env.METRO_ACCOUNT;
    else delete values.EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT;
    process.stdout.write(createHash("sha256").update(JSON.stringify(Object.keys(values).sort().map((key) => [key, values[key]]))).digest("hex"));
  '
}

metro_record_matches() {
  local record="$1" pid="$2" identity="$3" root="$4" fingerprint="$5" mode="$6" account="$7"
  METRO_RECORD="$record" METRO_PID="$pid" METRO_IDENTITY="$identity" METRO_ROOT="$root" METRO_FINGERPRINT="$fingerprint" METRO_MODE="$mode" METRO_ACCOUNT="$account" node -e '
    try {
      const r = JSON.parse(process.env.METRO_RECORD);
      const validMode = (r.mode === "normal" && r.account === "") || (r.mode === "test" && ["alex", "jamie", "casey", "riley"].includes(r.account));
      process.exit(validMode && r.pid === Number(process.env.METRO_PID) && r.identity === process.env.METRO_IDENTITY && r.checkout === process.env.METRO_ROOT && r.configFingerprint === process.env.METRO_FINGERPRINT && r.mode === process.env.METRO_MODE && r.account === process.env.METRO_ACCOUNT ? 0 : 1);
    } catch { process.exit(1); }
  '
}

metro_process_identity() {
  ps -p "$1" -o lstart= 2>/dev/null | sed 's/^[[:space:]]*//;s/[[:space:]]\+/ /g'
}

metro_process_is_descendant() {
  local process_pid="$1" launcher_pid="$2" parent_pid depth=0
  while [[ "$process_pid" =~ ^[0-9]+$ && "$depth" -lt 64 ]]; do
    [[ "$process_pid" == "$launcher_pid" ]] && return 0
    parent_pid="$(ps -p "$process_pid" -o ppid= 2>/dev/null | tr -d '[:space:]')"
    [[ "$parent_pid" =~ ^[0-9]+$ && "$parent_pid" != "$process_pid" && "$parent_pid" != 1 ]] || return 1
    process_pid="$parent_pid"
    depth=$((depth + 1))
  done
  return 1
}

metro_listener_pid() {
  local output status
  output="$(lsof -nP -t -iTCP:8081 -sTCP:LISTEN 2>&1)"; status=$?
  if [[ "$status" != 0 && ( "$output" == *"Permission denied"* || "$output" == *"Operation not permitted"* ) ]]; then
    echo denied; return 0
  fi
  if [[ "$output" =~ ^[0-9]+$ ]]; then echo "$output"; elif [[ -z "$output" ]]; then echo stopped; else echo unknown; fi
}

metro_admit() {
  local mode="$1" account="$2" root="$3" fingerprint="$4"
  local pid cwd status identity stored
  unset METRO_ADMITTED_PID
  pid="$(metro_listener_pid)"
  case "$pid" in
    stopped) return 0 ;;
    denied) echo "Cannot inspect Metro ownership (permission denied); no simulator or seed work was started." >&2; return 1 ;;
    unknown) echo "Port 8081 has multiple or unrecognized listeners; stop them before launching the simulator." >&2; return 1 ;;
  esac
  cwd="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1)"
  status="$(curl --silent --max-time 2 http://127.0.0.1:8081/status 2>/dev/null || true)"
  identity="$(metro_process_identity "$pid")"
  if [[ "$cwd" != "$root" || "$status" != packager-status:running || -z "$identity" ]]; then
    echo "Port 8081 is occupied by a foreign, stale, or unhealthy process (PID $pid, checkout ${cwd:-unknown}); it was left running." >&2
    echo "Stop the unrelated Metro process, then rerun the simulator launcher." >&2
    return 1
  fi
  if [[ ! -f "$METRO_SESSION_FILE" ]]; then
    echo "Healthy Metro PID $pid belongs to this checkout but has no launcher ownership record; mode and configuration are unknown." >&2
    echo "Stop that Metro process and relaunch with npm run ios:simulator or npm run ios:simulator:test." >&2
    return 1
  fi
  stored="$(METRO_SESSION_FILE="$METRO_SESSION_FILE" node -e 'try{process.stdout.write(JSON.stringify(require(process.env.METRO_SESSION_FILE)))}catch{process.exit(1)}' 2>/dev/null || true)"
  if [[ -z "$stored" ]] || ! metro_record_matches "$stored" "$pid" "$identity" "$root" "$fingerprint" "$mode" "$account"; then
    echo "Metro PID $pid is owned by this checkout but its process identity, configuration, mode, or account does not match this launch." >&2
    echo "Stop that Metro process and relaunch with the intended simulator mode/account." >&2
    return 1
  fi
  echo "Reusing verified Metro on port 8081 (PID $pid, mode $mode${account:+, account $account}). Its logs remain in its original terminal."
  METRO_ADMITTED_PID="$pid"
}

metro_record() {
  local pid="$1" mode="$2" account="$3" root="$4" fingerprint="$5" launcher_pid="$6" identity temp
  identity="$(metro_process_identity "$pid")"
  [[ -n "$identity" ]] || { echo "Metro started but its process identity could not be recorded." >&2; return 1; }
  if ! metro_process_is_descendant "$pid" "$launcher_pid" || [[ "$(metro_process_identity "$pid")" != "$identity" ]] || [[ "$(metro_listener_pid)" != "$pid" ]] || [[ "$(curl --silent --max-time 2 http://127.0.0.1:8081/status 2>/dev/null || true)" != packager-status:running ]]; then
    echo "Port 8081 became healthy, but its listener PID $pid is not the Expo process or a verified child of launcher PID $launcher_pid; it was left running." >&2
    return 1
  fi
  mkdir -p "$(dirname "$METRO_SESSION_FILE")"
  temp="${METRO_SESSION_FILE}.tmp.$$"
  METRO_PID="$pid" METRO_MODE="$mode" METRO_ACCOUNT="$account" METRO_ROOT="$root" METRO_FINGERPRINT="$fingerprint" METRO_IDENTITY="$identity" node -e '
    const fs=require("node:fs");const r={pid:Number(process.env.METRO_PID),identity:process.env.METRO_IDENTITY,checkout:process.env.METRO_ROOT,configFingerprint:process.env.METRO_FINGERPRINT,mode:process.env.METRO_MODE,account:process.env.METRO_ACCOUNT};fs.writeFileSync(process.argv[1],JSON.stringify(r)+"\n",{mode:0o600});
  ' "$temp"
  mv "$temp" "$METRO_SESSION_FILE"
}
