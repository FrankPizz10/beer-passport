#!/usr/bin/env bash
set -euo pipefail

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

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [[ "$NODE_MAJOR" != "24" || "$NODE_MINOR" -lt 3 ]]; then
  echo "BeerPassport requires Node 24.3 or newer within Node 24. Run 'nvm use' and retry." >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  echo "Missing .env. Create it from .env.example and add your local Firebase/API configuration." >&2
  exit 1
fi

# Use the versions installed from the committed lockfile. Falling back to
# globally installed CLIs can make simulator startup depend on machine state.
FIREBASE_CLI="$PWD/node_modules/.bin/firebase"
EXPO_CLI="$PWD/node_modules/.bin/expo"
if [[ ! -x "$FIREBASE_CLI" || ! -x "$EXPO_CLI" ]]; then
  echo "Project dependencies are missing. Run 'npm ci' with the pinned Node/npm versions, then retry." >&2
  exit 1
fi

API_URL=""
AUTH_EMULATOR_URL=""
FIREBASE_PROJECT_ID=""
while IFS='=' read -r key value; do
  value="${value%$'\r'}"
  case "$key" in
    EXPO_PUBLIC_API_URL) API_URL="$value" ;;
    EXPO_PUBLIC_FIREBASE_EMULATOR) AUTH_EMULATOR_URL="$value" ;;
    EXPO_PUBLIC_PROJECT_ID) FIREBASE_PROJECT_ID="$value" ;;
  esac
done < .env
API_URL="${API_URL#\"}"; API_URL="${API_URL%\"}"
AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL#\"}"; AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL%\"}"
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID#\"}"; FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID%\"}"
if [[ -z "$FIREBASE_PROJECT_ID" ]]; then
  FIREBASE_PROJECT_ID="$(node -p 'require("./.firebaserc").projects.default')"
fi

if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if ! curl --fail --silent --show-error --max-time 4 --output /dev/null "${API_URL%/}/"; then
    echo "Local BeerPassport API is not responding at $API_URL. Start the backend with its local Docker Compose instructions, then retry." >&2
    exit 1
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
DERIVED_DATA_PATH="${BEERPASSPORT_DERIVED_DATA:-${TMPDIR:-/tmp}/beerpassport-ios-simulator}"

if ! compgen -G 'ios/*.xcworkspace' >/dev/null; then
  "$EXPO_CLI" prebuild --platform ios
fi

WORKSPACE="$(find ios -maxdepth 1 -type d -name '*.xcworkspace' -print -quit)"
if [[ ! -d "$WORKSPACE" ]]; then
  echo "No generated Xcode workspace found under ios/." >&2
  exit 1
fi
SCHEME="$(basename "$WORKSPACE" .xcworkspace)"

SIMULATOR_INFO="$(
  xcrun simctl list devices available --json |
    SIMULATOR_NAME="$SIMULATOR_NAME" node -e '
      let input = "";
      process.stdin.on("data", chunk => input += chunk);
      process.stdin.on("end", () => {
        const { devices } = JSON.parse(input);
        const matches = Object.values(devices).flat().filter(device => device.name === process.env.SIMULATOR_NAME);
        const selected = matches.find(device => device.state === "Booted") ?? matches[0];
        if (!selected) {
          console.error(`No available simulator named "${process.env.SIMULATOR_NAME}".`);
          process.exit(1);
        }
        console.log(`${selected.udid} ${selected.state}`);
      });
    '
)"
read -r SIMULATOR_ID SIMULATOR_STATE <<< "$SIMULATOR_INFO"

if [[ "$SIMULATOR_STATE" != "Booted" ]]; then
  xcrun simctl boot "$SIMULATOR_ID"
fi
xcrun simctl bootstatus "$SIMULATOR_ID" -b

xcodebuild \
  -quiet \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Debug \
  -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
  -derivedDataPath "$DERIVED_DATA_PATH" \
  CODE_SIGNING_ALLOWED=YES \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY=- \
  build

APP_PATH="$DERIVED_DATA_PATH/Build/Products/Debug-iphonesimulator/${SCHEME}.app"
if [[ ! -d "$APP_PATH" ]]; then
  echo "Built app not found: $APP_PATH" >&2
  exit 1
fi

xcrun simctl install "$SIMULATOR_ID" "$APP_PATH"

echo "Starting Metro and opening BeerPassport on $SIMULATOR_NAME..."
"$EXPO_CLI" start --ios --dev-client --localhost
