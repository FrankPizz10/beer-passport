#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "The iOS simulator build requires macOS and Xcode." >&2
  exit 1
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

BUNDLE_ID="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP_PATH/Info.plist")"
xcrun simctl install "$SIMULATOR_ID" "$APP_PATH"
xcrun simctl launch "$SIMULATOR_ID" "$BUNDLE_ID"
