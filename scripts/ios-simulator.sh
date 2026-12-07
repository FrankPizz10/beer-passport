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
while IFS='=' read -r key value; do
  value="${value%$'\r'}"
  case "$key" in
    EXPO_PUBLIC_API_URL) API_URL="$value" ;;
    EXPO_PUBLIC_FIREBASE_EMULATOR) AUTH_EMULATOR_URL="$value" ;;
  esac
done < .env
API_URL="${API_URL#\"}"; API_URL="${API_URL%\"}"
AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL#\"}"; AUTH_EMULATOR_URL="${AUTH_EMULATOR_URL%\"}"

if [[ "$API_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if ! curl --fail --silent --show-error --max-time 4 --output /dev/null "${API_URL%/}/"; then
    echo "Local BeerPassport API is not responding at $API_URL. Start the backend with its local Docker Compose instructions, then retry." >&2
    exit 1
  fi
fi

if [[ "$AUTH_EMULATOR_URL" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$ ]]; then
  if ! curl --fail --silent --show-error --max-time 4 --output /dev/null "${AUTH_EMULATOR_URL%/}/"; then
    echo "Firebase Auth Emulator is not responding at $AUTH_EMULATOR_URL. Start it with 'firebase emulators:start --only auth --project beerpassport-b31d8', then retry." >&2
    exit 1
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
