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
if [[ "$NODE_MAJOR" != "24" ]]; then
  echo "BeerPassport requires Node 24. Run 'nvm use' and retry." >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  echo "Missing .env. Create it from .env.example and add your local Firebase/API configuration." >&2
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

if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if ! curl --fail --silent --show-error --max-time 4 --output /dev/null "${API_URL%/}/"; then
    echo "Local BeerPassport API is not responding at $API_URL. Start the backend with its local Docker Compose instructions, then retry." >&2
    exit 1
  fi
fi

AUTH_EMULATOR_PID=""
AUTH_EMULATOR_CONFIG=""
AUTH_EMULATOR_CONFIG_DIR=""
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
  if ! curl --fail --silent --max-time 2 --output /dev/null "${AUTH_EMULATOR_URL%/}/"; then
    if ! command -v firebase >/dev/null 2>&1; then
      echo "Firebase Auth Emulator is not responding at $AUTH_EMULATOR_URL, and the Firebase CLI is not installed. Install firebase-tools, then retry." >&2
      exit 1
    fi

    if [[ -z "$FIREBASE_PROJECT_ID" ]]; then
      FIREBASE_PROJECT_ID="$(node -p 'require("./.firebaserc").projects.default')"
    fi
    AUTH_EMULATOR_PORT="$(node -e 'process.stdout.write(new URL(process.argv[1]).port || "9099")' "$AUTH_EMULATOR_URL")"
    AUTH_EMULATOR_CONFIG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/beer-passport-auth.XXXXXX")"
    AUTH_EMULATOR_CONFIG="$AUTH_EMULATOR_CONFIG_DIR/firebase.json"
    node -e 'const { auth, singleProjectMode } = require("./firebase.json").emulators; auth.port = Number(process.argv[1]); process.stdout.write(JSON.stringify({ emulators: { auth, singleProjectMode, ui: { enabled: false } } }))' "$AUTH_EMULATOR_PORT" > "$AUTH_EMULATOR_CONFIG"

    echo "Firebase Auth Emulator is not running. Starting it for project $FIREBASE_PROJECT_ID..."
    firebase emulators:start \
      --only auth \
      --project "$FIREBASE_PROJECT_ID" \
      --config "$AUTH_EMULATOR_CONFIG" &
    AUTH_EMULATOR_PID=$!

    AUTH_EMULATOR_READY=false
    for _ in {1..30}; do
      if curl --fail --silent --max-time 1 --output /dev/null "${AUTH_EMULATOR_URL%/}/"; then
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
  else
    echo "Firebase Auth Emulator is already running at $AUTH_EMULATOR_URL."
  fi
fi

SIMULATOR_NAME="${IOS_SIMULATOR_NAME:-iPhone 18 Pro Max}"
DERIVED_DATA_PATH="${BEERPASSPORT_DERIVED_DATA:-${TMPDIR:-/tmp}/beerpassport-ios-simulator}"

if ! compgen -G 'ios/*.xcworkspace' >/dev/null; then
  npx expo prebuild --platform ios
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
npx expo start --ios --dev-client --localhost
