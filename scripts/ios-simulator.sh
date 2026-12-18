#!/usr/bin/env bash
set -euo pipefail

# Make the checkout being served visible even when several worktrees exist.
cd "$(dirname "$0")/.."
SIMULATOR_TEST_MODE="${1:-}"
SIMULATOR_TEST_ACCOUNT="${IOS_SIMULATOR_TEST_ACCOUNT:-alex}"
if [[ "$SIMULATOR_TEST_MODE" != "" && "$SIMULATOR_TEST_MODE" != "test" ]]; then
  echo "Unknown simulator launcher mode: $SIMULATOR_TEST_MODE" >&2
  exit 2
fi
if [[ "$SIMULATOR_TEST_MODE" == "test" && ! "$SIMULATOR_TEST_ACCOUNT" =~ ^(alex|jamie|casey|riley)$ ]]; then
  echo "IOS_SIMULATOR_TEST_ACCOUNT must be alex, jamie, casey, or riley." >&2
  exit 2
fi
echo "BeerPassport checkout: $(pwd -P)"
echo "Git branch: $(git branch --show-current 2>/dev/null || echo 'unknown')"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "The iOS simulator build requires macOS and Xcode." >&2
  exit 1
fi

# Homebrew installs CocoaPods here on Apple Silicon. Keep the caller's PATH
# entries after it so the selected Node/npm versions remain in use.
if [[ -d /opt/homebrew/bin ]]; then
  PATH="/opt/homebrew/bin:$PATH"
  export PATH
fi

# Use the project's pinned nvm installation when present, even if the shell
# that launched npm has not run nvm use.
PINNED_NODE_VERSION="$(<.nvmrc)"
PINNED_NODE_BIN="${NVM_DIR:-$HOME/.nvm}/versions/node/v${PINNED_NODE_VERSION}/bin"
if [[ -x "$PINNED_NODE_BIN/node" ]]; then
  PATH="$PINNED_NODE_BIN:$PATH"
  export PATH
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [[ "$NODE_MAJOR" != "24" || "$NODE_MINOR" -lt 3 ]]; then
  echo "BeerPassport requires Node 24.3 or newer within Node 24. Run 'nvm use' and retry." >&2
  exit 1
fi

LOCAL_ENV_FILE="$PWD/.env"
if [[ ! -f "$LOCAL_ENV_FILE" ]]; then
  GIT_COMMON_DIR="$(git rev-parse --git-common-dir 2>/dev/null || true)"
  if [[ -n "$GIT_COMMON_DIR" && "$GIT_COMMON_DIR" != /* ]]; then GIT_COMMON_DIR="$PWD/$GIT_COMMON_DIR"; fi
  if [[ -n "$GIT_COMMON_DIR" && -f "$GIT_COMMON_DIR/beerpassport-local.env" ]]; then
    LOCAL_ENV_FILE="$GIT_COMMON_DIR/beerpassport-local.env"
    echo "Using ignored shared local config from the Git worktree common directory."
  else
    echo "Missing .env. Create it from .env.example and add your local Firebase/API configuration." >&2
    exit 1
  fi
fi

# Use the versions installed from the committed lockfile. Falling back to
# globally installed CLIs can make simulator startup depend on machine state.
FIREBASE_CLI="$PWD/node_modules/.bin/firebase"
EXPO_CLI="$PWD/node_modules/.bin/expo"

API_URL=""
AUTH_EMULATOR_URL=""
FIREBASE_PROJECT_ID=""
while IFS='=' read -r key value; do
  value="${value%$'\r'}"
  case "$key" in
    EXPO_PUBLIC_API_URL) API_URL="$value" ;;
    EXPO_PUBLIC_FIREBASE_EMULATOR) AUTH_EMULATOR_URL="$value" ;;
    EXPO_PUBLIC_PROJECT_ID) FIREBASE_PROJECT_ID="$value" ;;
    EXPO_PUBLIC_*)
      value="${value#\"}"; value="${value%\"}"
      value="${value#\'}"; value="${value%\'}"
      export "$key=$value"
      ;;
  esac
done < "$LOCAL_ENV_FILE"
API_URL="${API_URL#\"}"; API_URL="${API_URL%\"}"
AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL#\"}"; AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL%\"}"
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID#\"}"; FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID%\"}"
if [[ "$SIMULATOR_TEST_MODE" == "test" ]]; then
  if [[ ! "$API_URL" =~ ^http://(localhost|127\.0\.0\.1):3000/?$ || ! "$AUTH_EMULATOR_URL" =~ ^http://(localhost|127\.0\.0\.1):9099/?$ || "$FIREBASE_PROJECT_ID" != "beerpassport-b31d8" ]]; then
    echo "Authenticated simulator testing requires the local API at port 3000 and Auth Emulator at port 9099 for beerpassport-b31d8. Refusing test mode." >&2
    exit 1
  fi
  export EXPO_PUBLIC_SIMULATOR_TEST_MODE=true
  export EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT="$SIMULATOR_TEST_ACCOUNT"
else
  export EXPO_PUBLIC_SIMULATOR_TEST_MODE=false
  unset EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT
fi
if [[ -z "$FIREBASE_PROJECT_ID" ]]; then
  FIREBASE_PROJECT_ID="$(node -p 'require("./.firebaserc").projects.default')"
fi
export EXPO_PUBLIC_API_URL="$API_URL"
export EXPO_PUBLIC_FIREBASE_EMULATOR="$AUTH_EMULATOR_URL"
export EXPO_PUBLIC_PROJECT_ID="$FIREBASE_PROJECT_ID"

# Synchronize npm, generated native config, and CocoaPods before starting any
# Docker or Firebase services. Standard and authenticated test launches share
# this exact preflight and the lockfile remains the source of package versions.
if ! bash scripts/ios-dependency-preflight.sh preflight; then
  echo "iOS dependency preflight failed; no emulator services were started." >&2
  exit 1
fi
if [[ ! -x "$FIREBASE_CLI" || ! -x "$EXPO_CLI" ]]; then
  echo "Required local Expo/Firebase CLIs are still missing after dependency preflight. Check the npm lockfile and install diagnostics." >&2
  exit 1
fi

# Keep SwiftPM binary artifacts out of TMPDIR, which macOS may purge while
# leaving Xcode's package-resolution metadata behind.
DERIVED_DATA_PATH="${BEERPASSPORT_DERIVED_DATA:-$HOME/Library/Developer/Xcode/DerivedData/BeerPassport-ios-simulator}"
swift_package_artifacts_are_complete() {
  local source_packages_path="$1/SourcePackages"
  local artifact_plist

  for artifact_plist in \
    "$source_packages_path/artifacts/firebase-ios-sdk/FirebaseAnalytics/FirebaseAnalytics.xcframework/Info.plist" \
    "$source_packages_path/artifacts/googleappmeasurement/GoogleAppMeasurement/GoogleAppMeasurement.xcframework/Info.plist"; do
    if [[ ! -s "$artifact_plist" ]] || ! plutil -lint "$artifact_plist" >/dev/null 2>&1; then
      return 1
    fi
  done
  return 0
}

# Xcode may retain package metadata after macOS removes temporary binary
# artifacts. Keep the original build cache, but validate the actual XCFramework
# manifests before reusing the fallback cache.
if [[ -d "$DERIVED_DATA_PATH/SourcePackages" ]] && ! swift_package_artifacts_are_complete "$DERIVED_DATA_PATH"; then
  REPAIR_DATA_PATH="${DERIVED_DATA_PATH}-recovered"
  if [[ -d "$REPAIR_DATA_PATH/SourcePackages" ]] && ! swift_package_artifacts_are_complete "$REPAIR_DATA_PATH"; then
    echo "The fallback Swift package cache is incomplete; refreshing its package artifacts."
    rm -rf "$REPAIR_DATA_PATH/SourcePackages"
  fi
  DERIVED_DATA_PATH="$REPAIR_DATA_PATH"
  echo "Swift package artifacts are missing; using a fresh Xcode build cache at $DERIVED_DATA_PATH."
fi

WORKSPACE="$(find ios -maxdepth 1 -type d -name '*.xcworkspace' -print -quit)"
if [[ ! -d "$WORKSPACE" ]]; then
  echo "No generated Xcode workspace found under ios/." >&2
  exit 1
fi
SCHEME="$(basename "$WORKSPACE" .xcworkspace)"

resolve_swift_package_dependencies() {
  xcodebuild \
    -quiet \
    -resolvePackageDependencies \
    -workspace "$WORKSPACE" \
    -scheme "$SCHEME" \
    -derivedDataPath "$DERIVED_DATA_PATH"
}

SWIFT_PACKAGE_RESOLVED="$WORKSPACE/xcshareddata/swiftpm/Package.resolved"
SWIFT_PROJECT_FILE="${WORKSPACE%.xcworkspace}.xcodeproj/project.pbxproj"
swift_package_signature() {
  local inputs=("$SWIFT_PROJECT_FILE")
  [[ ! -f "$SWIFT_PACKAGE_RESOLVED" ]] || inputs+=("$SWIFT_PACKAGE_RESOLVED")
  shasum -a 256 "${inputs[@]}" | shasum -a 256 | awk '{print $1}'
}
SWIFT_PACKAGE_SIGNATURE="$(swift_package_signature)"
SWIFT_PACKAGE_SIGNATURE_FILE="$DERIVED_DATA_PATH/BeerPassport-swift-packages.signature"
if [[ ! -f "$SWIFT_PACKAGE_SIGNATURE_FILE" || "$(<"$SWIFT_PACKAGE_SIGNATURE_FILE")" != "$SWIFT_PACKAGE_SIGNATURE" ]] || ! swift_package_artifacts_are_complete "$DERIVED_DATA_PATH"; then
  echo "Swift package inputs changed or cached Firebase artifacts are incomplete; resolving dependencies..."
  if [[ -d "$DERIVED_DATA_PATH/SourcePackages" ]] && ! swift_package_artifacts_are_complete "$DERIVED_DATA_PATH"; then
    rm -rf "$DERIVED_DATA_PATH/SourcePackages"
  fi
  if ! resolve_swift_package_dependencies || ! swift_package_artifacts_are_complete "$DERIVED_DATA_PATH"; then
    echo "Firebase Swift package artifacts are still incomplete after resolution. Check network access to the Swift package artifact hosts, then rerun npm run ios:simulator." >&2
    exit 1
  fi
  printf '%s\n' "$(swift_package_signature)" > "$SWIFT_PACKAGE_SIGNATURE_FILE"
else
  echo "Swift package dependencies are unchanged; reusing resolved packages."
fi


if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if ! curl --fail --silent --max-time 4 --output /dev/null "${API_URL%/}/"; then
    # The checked-in Compose file binds the API to loopback port 3000. Do not
    # start it for a custom API URL that it cannot possibly satisfy.
    if [[ ! "$API_URL" =~ ^http://(localhost|127\.0\.0\.1):3000/?$ ]]; then
      echo "Local API is not responding at $API_URL. Start the service configured for that URL, then retry." >&2
      exit 1
    fi
    BACKEND_DIR="${BEERPASSPORT_BACKEND_DIR:-$HOME/SoftwareProjects/BeerPassport/Backend/beer-passport-server}"
    if [[ ! -f "$BACKEND_DIR/docker-compose.local.yml" ]]; then
      echo "Local backend Compose file not found in $BACKEND_DIR. Set BEERPASSPORT_BACKEND_DIR to your backend checkout and retry." >&2
      exit 1
    fi
    if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
      echo "Docker is required to start the local API. Start Docker Desktop and retry." >&2
      exit 1
    fi
    echo "Starting the local API and database from $BACKEND_DIR..."
    docker compose -f "$BACKEND_DIR/docker-compose.local.yml" up --build -d
    API_READY=false
    for _ in {1..60}; do
      if curl --fail --silent --max-time 2 --output /dev/null "${API_URL%/}/"; then
        API_READY=true
        break
      fi
      sleep 1
    done
    if [[ "$API_READY" != true ]]; then
      echo "Local API did not become ready at $API_URL. Check Docker Compose logs and retry." >&2
      exit 1
    fi
  fi
fi

AUTH_EMULATOR_PID=""
AUTH_EMULATOR_CONFIG=""
AUTH_EMULATOR_CONFIG_DIR=""
AUTH_EMULATOR_UI_URL=""
AUTH_EMULATOR_DATA="$PWD/.firebase/auth-emulator-data"
AUTH_EMULATOR_UI_PORT_FILE="$PWD/.firebase/auth-emulator-ui-port"
cleanup() {
  if [[ -n "$AUTH_EMULATOR_PID" ]] && kill -0 "$AUTH_EMULATOR_PID" 2>/dev/null; then
    echo "Stopping the Firebase Auth Emulator started by this command..."
    kill -INT "$AUTH_EMULATOR_PID" 2>/dev/null || true
    wait "$AUTH_EMULATOR_PID" 2>/dev/null || true
  fi
  if [[ -n "$AUTH_EMULATOR_CONFIG" ]]; then
    rm -f "$AUTH_EMULATOR_CONFIG"
  fi
  if [[ -n "$AUTH_EMULATOR_CONFIG_DIR" ]]; then
    rmdir "$AUTH_EMULATOR_CONFIG_DIR" 2>/dev/null || true
  fi
}
trap cleanup EXIT

if [[ "$AUTH_EMULATOR_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  AUTH_EMULATOR_CONFIG_URL="${AUTH_EMULATOR_URL%/}/emulator/v1/projects/$FIREBASE_PROJECT_ID/config"
  if ! curl --fail --silent --max-time 2 --output /dev/null "$AUTH_EMULATOR_CONFIG_URL"; then
    AUTH_EMULATOR_PORT="$(node -e 'process.stdout.write(new URL(process.argv[1]).port || "9099")' "$AUTH_EMULATOR_URL")"
    AUTH_EMULATOR_UI_DEFAULT_PORT="$(node -e 'process.stdout.write(String(require("./firebase.json").emulators.ui?.port || 4000))')"
    AUTH_EMULATOR_UI_PORT="$(node -e '
      const net = require("node:net");
      const start = Number(process.argv[1]);
      const end = Number(process.argv[2]);
      const tryPort = (port) => {
        if (port > end) {
          console.error(`No available Firebase Emulator UI port between ${start} and ${end}.`);
          process.exit(1);
        }
        const server = net.createServer();
        server.once("error", () => tryPort(port + 1));
        server.listen(port, "127.0.0.1", () => server.close(() => process.stdout.write(String(port))));
      };
      tryPort(start);
    ' "$AUTH_EMULATOR_UI_DEFAULT_PORT" 4100)"
    AUTH_EMULATOR_UI_URL="http://127.0.0.1:$AUTH_EMULATOR_UI_PORT"
    AUTH_EMULATOR_CONFIG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/beer-passport-auth.XXXXXX")"
    AUTH_EMULATOR_CONFIG="$AUTH_EMULATOR_CONFIG_DIR/firebase.json"
    node -e 'const { auth, singleProjectMode, ui } = require("./firebase.json").emulators; auth.port = Number(process.argv[1]); ui.enabled = true; ui.host = "127.0.0.1"; ui.port = Number(process.argv[2]); process.stdout.write(JSON.stringify({ emulators: { auth, singleProjectMode, ui } }))' "$AUTH_EMULATOR_PORT" "$AUTH_EMULATOR_UI_PORT" > "$AUTH_EMULATOR_CONFIG"
    mkdir -p "$AUTH_EMULATOR_DATA"
    printf '%s\n' "$AUTH_EMULATOR_UI_PORT" > "$AUTH_EMULATOR_UI_PORT_FILE"

    echo "Firebase Auth Emulator is not running. Starting it for project $FIREBASE_PROJECT_ID..."
    echo "Firebase Emulator UI will use port $AUTH_EMULATOR_UI_PORT."
    "$FIREBASE_CLI" emulators:start \
      --only auth \
      --project "$FIREBASE_PROJECT_ID" \
      --config "$AUTH_EMULATOR_CONFIG" \
      --import "$AUTH_EMULATOR_DATA" \
      --export-on-exit "$AUTH_EMULATOR_DATA" &
    AUTH_EMULATOR_PID=$!

    AUTH_EMULATOR_READY=false
    for _ in {1..30}; do
      if curl --fail --silent --max-time 1 --output /dev/null "$AUTH_EMULATOR_CONFIG_URL"; then
        AUTH_EMULATOR_READY=true
        break
      fi
      if ! kill -0 "$AUTH_EMULATOR_PID" 2>/dev/null; then
        wait "$AUTH_EMULATOR_PID" || true
        break
      fi
      sleep 1
    done
    if [[ "$AUTH_EMULATOR_READY" != true ]]; then
      echo "Firebase Auth Emulator did not become ready at $AUTH_EMULATOR_URL." >&2
      exit 1
    fi
    echo "Firebase Auth Emulator is ready."
    AUTH_EMULATOR_UI_READY=false
    for _ in {1..30}; do
      AUTH_EMULATOR_UI_CONFIG="$(curl --fail --silent --max-time 1 "$AUTH_EMULATOR_UI_URL/api/config" 2>/dev/null || true)"
      if [[ -n "$AUTH_EMULATOR_UI_CONFIG" ]] && printf '%s' "$AUTH_EMULATOR_UI_CONFIG" | node -e 'let data=""; process.stdin.on("data", chunk => data += chunk); process.stdin.on("end", () => process.exit(JSON.parse(data).projectId === process.argv[1] ? 0 : 1))' "$FIREBASE_PROJECT_ID"; then
        AUTH_EMULATOR_UI_READY=true
        break
      fi
      if ! kill -0 "$AUTH_EMULATOR_PID" 2>/dev/null; then
        wait "$AUTH_EMULATOR_PID" || true
        break
      fi
      sleep 1
    done
    if [[ "$AUTH_EMULATOR_UI_READY" != true ]]; then
      echo "Firebase Emulator UI did not become ready at $AUTH_EMULATOR_UI_URL." >&2
      exit 1
    fi
    echo "Firebase Emulator UI is available at $AUTH_EMULATOR_UI_URL."
  else
    AUTH_EMULATOR_UI_DEFAULT_PORT="$(node -e 'process.stdout.write(String(require("./firebase.json").emulators.ui?.port || 4000))')"
    AUTH_EMULATOR_UI_SAVED_PORT=""
    if [[ -f "$AUTH_EMULATOR_UI_PORT_FILE" ]]; then
      AUTH_EMULATOR_UI_SAVED_PORT="$(<"$AUTH_EMULATOR_UI_PORT_FILE")"
    fi
    AUTH_EMULATOR_UI_PORT=""
    for candidate_port in "$AUTH_EMULATOR_UI_DEFAULT_PORT" "$AUTH_EMULATOR_UI_SAVED_PORT" {4000..4100}; do
      if [[ ! "$candidate_port" =~ ^[0-9]+$ ]]; then
        continue
      fi
      candidate_url="http://127.0.0.1:$candidate_port/api/config"
      candidate_config="$(curl --fail --silent --max-time 0.25 "$candidate_url" 2>/dev/null || true)"
      if [[ -n "$candidate_config" ]] && printf '%s' "$candidate_config" | node -e 'let data=""; process.stdin.on("data", chunk => data += chunk); process.stdin.on("end", () => process.exit(JSON.parse(data).projectId === process.argv[1] ? 0 : 1))' "$FIREBASE_PROJECT_ID"; then
        AUTH_EMULATOR_UI_PORT="$candidate_port"
        break
      fi
    done
    if [[ -z "$AUTH_EMULATOR_UI_PORT" ]]; then
      echo "Firebase Auth Emulator is running at $AUTH_EMULATOR_URL, but its Emulator UI was not found on ports 4000-4100." >&2
      echo "Stop that emulator and rerun this command so Auth and the UI start together." >&2
      exit 1
    fi
    AUTH_EMULATOR_UI_URL="http://127.0.0.1:$AUTH_EMULATOR_UI_PORT"
    echo "Firebase Auth Emulator is already running at $AUTH_EMULATOR_URL for project $FIREBASE_PROJECT_ID."
    echo "Firebase Emulator UI is available at $AUTH_EMULATOR_UI_URL."
  fi
fi

# Keep local Auth Emulator accounts paired with the synthetic Postgres
# profiles used by the local Docker API. This seeder has explicit guards
# for the local project/database and is idempotent, so it is safe on each
# simulator start. Never seed when pointing at a non-loopback API.
if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if [[ ! "$AUTH_EMULATOR_URL" =~ ^http://(localhost|127\.0\.0\.1):9099(/.*)?$ ]]; then
    echo "The local API requires the local Firebase Auth Emulator at port 9099. Set EXPO_PUBLIC_FIREBASE_EMULATOR=http://127.0.0.1:9099 in .env and retry." >&2
    exit 1
  fi
  if [[ -z "$FIREBASE_PROJECT_ID" ]]; then
    FIREBASE_PROJECT_ID="$(node -p 'require("./.firebaserc").projects.default')"
  fi
  if [[ "$FIREBASE_PROJECT_ID" != "beerpassport-b31d8" ]]; then
    echo "Local test users are configured for Firebase project beerpassport-b31d8, not $FIREBASE_PROJECT_ID." >&2
    exit 1
  fi
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker is required to seed local Firebase Auth Emulator users and profiles." >&2
    exit 1
  fi
  API_CONTAINER="$(docker ps \
    --filter label=com.docker.compose.project=beerpassport-local \
    --filter label=com.docker.compose.service=api \
    --format '{{.ID}}' | head -n 1)"
  if [[ -z "$API_CONTAINER" ]]; then
    echo "The local BeerPassport API container was not found; start docker-compose.local.yml and retry." >&2
    exit 1
  fi
  echo "Seeding local Auth Emulator users and matching API profiles..."
  docker exec "$API_CONTAINER" node scripts/seed-local-users.js
fi

SIMULATOR_NAME="${IOS_SIMULATOR_NAME:-iPhone 18 Pro Max}"
SIMULATOR_EXPLICIT="${IOS_SIMULATOR_NAME:+true}"

SIMULATOR_INFO="$(
  xcrun simctl list devices available --json |
    SIMULATOR_NAME="$SIMULATOR_NAME" SIMULATOR_EXPLICIT="$SIMULATOR_EXPLICIT" node -e '
      let input = "";
      process.stdin.on("data", chunk => input += chunk);
      process.stdin.on("end", () => {
        const { devices } = JSON.parse(input);
        const available = Object.values(devices).flat();
        const matches = available.filter(device => device.name === process.env.SIMULATOR_NAME);
        let selected = matches.find(device => device.state === "Booted") ?? matches[0];
        if (!selected && !process.env.SIMULATOR_EXPLICIT) {
          const phones = available.filter(device => device.name.startsWith("iPhone"));
          selected = phones.find(device => device.state === "Booted") ?? phones[0];
        }
        if (!selected) {
          console.error(process.env.SIMULATOR_EXPLICIT
            ? `No available simulator named "${process.env.SIMULATOR_NAME}".`
            : "No available iPhone simulator. Install an iOS runtime in Xcode and retry.");
          process.exit(1);
        }
        console.log(`${selected.udid}\t${selected.state}\t${selected.name}`);
      });
    '
)"
IFS=$'\t' read -r SIMULATOR_ID SIMULATOR_STATE SIMULATOR_NAME <<< "$SIMULATOR_INFO"

if [[ "$SIMULATOR_STATE" != "Booted" ]]; then
  xcrun simctl boot "$SIMULATOR_ID"
fi
if [[ -d /Applications/Xcode.app/Contents/Applications/DeviceHub.app ]]; then
  open -a /Applications/Xcode.app/Contents/Applications/DeviceHub.app
else
  open -a Simulator
fi
xcrun simctl bootstatus "$SIMULATOR_ID" -b

APP_PATH="$DERIVED_DATA_PATH/Build/Products/Debug-iphonesimulator/${SCHEME}.app"
NATIVE_SIGNATURE="$(bash scripts/ios-dependency-preflight.sh signature)"
BUILD_SIGNATURE="$(printf '%s\n%s\n%s\n' "$NATIVE_SIGNATURE" "$SIMULATOR_ID" "$(xcodebuild -version)")"
BUILD_SIGNATURE="$(printf '%s' "$BUILD_SIGNATURE" | shasum -a 256 | awk '{print $1}')"
BUILD_SIGNATURE_FILE="$DERIVED_DATA_PATH/BeerPassport-ios-simulator.signature"
if [[ ! -d "$APP_PATH" || ! -f "$BUILD_SIGNATURE_FILE" || "$(<"$BUILD_SIGNATURE_FILE")" != "$BUILD_SIGNATURE" ]]; then
  XCODEBUILD_LOG="$(mktemp "${TMPDIR:-/tmp}/beerpassport-xcodebuild.XXXXXX")"
  if xcodebuild \
    -quiet \
    -workspace "$WORKSPACE" \
    -scheme "$SCHEME" \
    -configuration Debug \
    -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
    -derivedDataPath "$DERIVED_DATA_PATH" \
    CODE_SIGNING_ALLOWED=YES \
    CODE_SIGNING_REQUIRED=NO \
    CODE_SIGN_IDENTITY=- \
    build >"$XCODEBUILD_LOG" 2>&1; then
    rm -f "$XCODEBUILD_LOG"
    printf '%s\n' "$BUILD_SIGNATURE" > "$BUILD_SIGNATURE_FILE"
  else
    XCODEBUILD_STATUS=$?
    cat "$XCODEBUILD_LOG" >&2
    rm -f "$XCODEBUILD_LOG"
    echo "Native simulator build failed. Review the Xcode diagnostics and dependency preflight output." >&2
    exit "$XCODEBUILD_STATUS"
  fi
else
  echo "Native inputs are unchanged; reusing the existing simulator build."
fi

if [[ ! -d "$APP_PATH" ]]; then
  echo "Built app not found: $APP_PATH" >&2
  exit 1
fi

xcrun simctl install "$SIMULATOR_ID" "$APP_PATH"

# A second Expo start can choose a different port and leave the simulator
# attached to an older checkout. Reuse a healthy server only when its process
# is running from this exact checkout; never stop an unrelated process.
METRO_PIDS="$(lsof -nP -t -iTCP:8081 -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$METRO_PIDS" ]]; then
  if [[ ! "$METRO_PIDS" =~ ^[0-9]+$ ]]; then
    echo "Port 8081 has multiple listeners; stop them before starting the simulator." >&2
    exit 1
  fi
  METRO_CWD="$(lsof -a -p "$METRO_PIDS" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
  if [[ "$METRO_CWD" != "$(pwd -P)" ]] || [[ "$(curl --silent --max-time 2 http://127.0.0.1:8081/status || true)" != "packager-status:running" ]]; then
    echo "Port 8081 is occupied by a process that is not a healthy Metro server for this checkout (PID $METRO_PIDS, directory ${METRO_CWD:-unknown})." >&2
    echo "Stop that process, then run npm run ios:simulator again." >&2
    exit 1
  fi
  echo "Reusing Metro on port 8081 from this checkout (PID $METRO_PIDS). Its logs remain in its original terminal."
  if [[ "$SIMULATOR_TEST_MODE" == "test" ]]; then
    # Metro's Expo-public environment is captured when the server starts.
    # Reusing a standard-mode process here would open Home with stale auth and
    # make the test launcher appear successful despite test auth never running.
    METRO_ENV="$(ps eww -p "$METRO_PIDS" -o command= 2>/dev/null || true)"
    if [[ "$METRO_ENV" != *"EXPO_PUBLIC_SIMULATOR_TEST_MODE=true"* || "$METRO_ENV" != *"EXPO_PUBLIC_SIMULATOR_TEST_ACCOUNT=$SIMULATOR_TEST_ACCOUNT"* ]]; then
      unset METRO_ENV
      echo "The running Metro process was not started for simulator test account '$SIMULATOR_TEST_ACCOUNT'; its environment cannot be changed while running." >&2
      echo "Stop that Metro process, then rerun npm run ios:simulator:test to start it with the selected local account." >&2
      exit 1
    fi
    unset METRO_ENV
  fi
  xcrun simctl openurl "$SIMULATOR_ID" 'exp+beerpassport://?__expo_url=http%3A%2F%2F127.0.0.1%3A8081'
  echo "Keep this terminal open for the local services; press Ctrl+C to stop services started here."
  while kill -0 "$METRO_PIDS" 2>/dev/null; do sleep 2; done
  echo "The reused Metro process stopped. Run npm run ios:simulator again."
else
  echo "Starting Metro and opening BeerPassport on $SIMULATOR_NAME..."
  "$EXPO_CLI" start --ios --dev-client --localhost --port 8081
fi
