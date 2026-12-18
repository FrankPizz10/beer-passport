#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
IOS_DIR="${BEERPASSPORT_IOS_DIR:-ios}"
if [[ "$IOS_DIR" != /* ]]; then IOS_DIR="$PWD/$IOS_DIR"; fi
EXPO_CLI="$PWD/node_modules/.bin/expo"

hash_inputs() {
  node --input-type=module - "$1" <<'NODE'
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const mode = process.argv[2];
const root = process.cwd();
const files = new Set();
const add = (path) => { if (existsSync(path)) files.add(path); };
const walk = (dir) => {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) add(path);
  }
};
const walkPodspecs = (dir) => {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walkPodspecs(path);
    else if (entry.isFile() && entry.name.endsWith(".podspec")) {
      add(path);
      let packageDir = dir;
      while (packageDir.startsWith(join(root, "node_modules"))) {
        const packageJson = join(packageDir, "package.json");
        if (existsSync(packageJson)) {
          add(packageJson);
          break;
        }
        const parent = join(packageDir, "..");
        if (parent === packageDir) break;
        packageDir = parent;
      }
    }
  }
};

if (mode === "prebuild") {
  for (const name of ["app.json", "app.config.js", "app.config.ts", "app.config.mjs"]) add(join(root, name));
  walk(join(root, "plugins"));
  walkPodspecs(join(root, "node_modules"));
} else if (mode === "pods") {
  for (const name of ["Podfile", "Podfile.lock", "Podfile.properties.json"]) add(join(root, "ios", name));
  walk(join(root, "ios/Pods/Local Podspecs"));
  walkPodspecs(join(root, "node_modules"));
} else if (mode === "native") {
  for (const name of ["app.json", "app.config.js", "app.config.ts", "app.config.mjs"]) add(join(root, name));
  walk(join(root, "plugins"));
  for (const name of ["Podfile", "Podfile.lock", "Podfile.properties.json", "Pods/Pods.xcodeproj/project.pbxproj", "Pods/Manifest.lock"]) add(join(root, "ios", name));
  for (const entry of readdirSync(join(root, "ios"), { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.endsWith(".xcodeproj")) add(join(root, "ios", entry.name, "project.pbxproj"));
  }
  walk(join(root, "ios/Pods/Local Podspecs"));
  walkPodspecs(join(root, "node_modules"));
  add(join(root, "GoogleService-Info.plist"));
  for (const entry of readdirSync(join(root, "ios"), { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.endsWith(".xcworkspace")) {
      add(join(root, "ios", entry.name, "xcshareddata/swiftpm/Package.resolved"));
    }
  }
} else {
  throw new Error(`Unknown signature mode: ${mode}`);
}

const hash = createHash("sha256");
for (const path of [...files].sort()) {
  hash.update(relative(root, path));
  hash.update("\0");
  hash.update(readFileSync(path));
  hash.update("\0");
}
process.stdout.write(hash.digest("hex"));
NODE
}

preflight_npm() {
  local mismatch lock_hash after_hash
  mismatch="$(node <<'NODE'
const fs = require("node:fs");
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
const installedLockPath = "node_modules/.package-lock.json";
const installedLock = fs.existsSync(installedLockPath)
  ? JSON.parse(fs.readFileSync(installedLockPath, "utf8"))
  : null;
const specs = { ...manifest.dependencies, ...manifest.devDependencies };
const lockRoot = lock.packages?.[""] ?? {};
const mismatches = [];
for (const group of ["dependencies", "devDependencies"]) {
  const expected = manifest[group] ?? {};
  const locked = lockRoot[group] ?? {};
  for (const [name, spec] of Object.entries(expected)) {
    if (locked[name] !== spec) {
      console.error(`package.json and package-lock.json disagree for ${name}: ${spec} vs ${locked[name] ?? "missing"}`);
      process.exit(2);
    }
  }
}
for (const name of Object.keys(specs)) {
  const packagePath = `node_modules/${name}`;
  const expected = lock.packages?.[packagePath]?.version;
  if (!expected) {
    console.error(`package-lock.json has no resolved version for ${name}; update the lockfile deliberately and retry.`);
    process.exit(2);
  }
  let actual;
  try { actual = JSON.parse(fs.readFileSync(`${packagePath}/package.json`, "utf8")).version; }
  catch { actual = null; }
  const installed = installedLock?.packages?.[packagePath]?.version;
  if (actual !== expected || installed !== expected) mismatches.push(`${name}@${expected}`);
}
process.stdout.write(mismatches.join("\n"));
NODE
)" || {
    echo "npm manifest/lockfile mismatch detected. Do not regenerate or replace the lockfile automatically; reconcile package.json and package-lock.json intentionally, then rerun." >&2
    return 1
  }
  if [[ -z "$mismatch" ]]; then
    echo "npm dependencies match package-lock.json."
    return
  fi

  echo "Repairing installed npm packages from the existing package-lock.json:"
  printf '%s\n' "$mismatch"
  lock_hash="$(shasum -a 256 package-lock.json | awk '{print $1}')"
  if ! npm install --no-save --no-audit --no-fund; then
    echo "npm could not synchronize node_modules from package-lock.json. Fix the reported package/install issue; the lockfile was not intentionally changed." >&2
    return 1
  fi
  after_hash="$(shasum -a 256 package-lock.json | awk '{print $1}')"
  if [[ "$after_hash" != "$lock_hash" ]]; then
    echo "npm changed package-lock.json while synchronizing. Stop and review the lockfile diff; simulator startup will not continue." >&2
    return 1
  fi
  mismatch="$(node <<'NODE'
const fs = require("node:fs");
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
const installed = JSON.parse(fs.readFileSync("node_modules/.package-lock.json", "utf8"));
const specs = { ...manifest.dependencies, ...manifest.devDependencies };
for (const name of Object.keys(specs)) {
  const path = `node_modules/${name}`;
  const expected = lock.packages?.[path]?.version;
  let actual;
  try { actual = JSON.parse(fs.readFileSync(`${path}/package.json`, "utf8")).version; } catch { actual = null; }
  if (!expected || actual !== expected || installed.packages?.[path]?.version !== expected) console.log(`${name}@${expected ?? "missing"}`);
}
NODE
)"
  if [[ -n "$mismatch" ]]; then
    echo "npm synchronization completed but these direct dependencies still differ from the lockfile:" >&2
    printf '%s\n' "$mismatch" >&2
    return 1
  fi
}

sync_local_podspecs() {
  local lock_file="$IOS_DIR/Podfile.lock" pod_name source_path expected current podspec_output
  if [[ ! -f "$lock_file" ]]; then return; fi
  if ! command -v pod >/dev/null 2>&1; then
    echo "CocoaPods is required to inspect iOS podspec state. Install CocoaPods, then rerun the simulator launcher." >&2
    return 1
  fi
  local specs_file
  specs_file="$(mktemp "${TMPDIR:-/tmp}/beerpassport-local-pods.XXXXXX")"
  if ! ruby -ryaml -e '
    lock = YAML.load_file(ARGV[0]);
    (lock["EXTERNAL SOURCES"] || {}).each do |name, source|
      path = source[:podspec] || source[":podspec"] || source[:path] || source[":path"]
      checksum = (lock["SPEC CHECKSUMS"] || {})[name]
      puts [name, path, checksum].join("\t") if path
    end
  ' "$lock_file" > "$specs_file"; then
    rm -f "$specs_file"
    echo "Could not inspect local pod sources in $lock_file." >&2
    return 1
  fi

  while IFS=$'\t' read -r pod_name source_path expected; do
    [[ -n "$pod_name" && -n "$source_path" && -n "$expected" ]] || continue
    if [[ "$source_path" != /* ]]; then source_path="$IOS_DIR/$source_path"; fi
    if [[ ! -f "$source_path" && -d "$source_path" ]]; then
      if [[ -f "$source_path/$pod_name.podspec" ]]; then
        source_path="$source_path/$pod_name.podspec"
      fi
    fi
    if [[ ! -f "$source_path" || "$source_path" != *.podspec ]]; then
      if [[ "$source_path" == *.podspec ]]; then
        echo "Could not read the local podspec for $pod_name ($source_path). Review Podfile.lock and node_modules; no CocoaPods update was attempted." >&2
        rm -f "$specs_file"
        return 1
      fi
      # Some React Native facade pods have only a generated :path source and
      # no package podspec. Their sandbox is still checked by Manifest.lock.
      continue
    fi
    podspec_output="$(mktemp "${TMPDIR:-/tmp}/beerpassport-podspec-output.XXXXXX")"
    if ! pod ipc spec "$source_path" >"$podspec_output" 2>&1; then
      # Expo podspecs can call helpers supplied by the real Podfile and
      # React Native integration (for example get_folly_config or
      # add_dependency). `pod ipc spec` evaluates them outside that context.
      # Their source and package metadata are inputs to pods_signature, so a
      # change still forces `pod install`, where CocoaPods evaluates them in
      # the real Podfile context.
      if [[ "$source_path" == */node_modules/expo*/*.podspec ]] && grep -Eq "undefined method.*(get_folly_config|add_dependency).*for (module )?Pod" "$podspec_output"; then
        echo "$pod_name podspec requires Expo/React Native Podfile helpers; CocoaPods will validate it during lockfile/sandbox synchronization."
        rm -f "$podspec_output"
        continue
      fi
      echo "CocoaPods could not read the local podspec for $pod_name ($source_path). No pod update was attempted." >&2
      cat "$podspec_output" >&2
      rm -f "$podspec_output"
      rm -f "$specs_file"
      return 1
    fi
    current="$(shasum -a 1 "$podspec_output" | awk '{print $1}')"
    rm -f "$podspec_output"
    local stored_snapshot="$IOS_DIR/Pods/Local Podspecs/$pod_name.podspec.json"
    local snapshot_checksum=""
    if [[ -f "$stored_snapshot" ]]; then snapshot_checksum="$(shasum -a 1 "$stored_snapshot" | awk '{print $1}')"; fi
    if [[ "$current" != "$expected" || ( -n "$snapshot_checksum" && "$current" != "$snapshot_checksum" ) ]]; then
      if [[ "${PODSPEC_CHECK_ONLY:-false}" == true ]]; then
        echo "Changed local podspec detected for $pod_name; targeted recovery is: pod update $pod_name --no-repo-update."
        PODSPEC_UPDATED=true
        continue
      fi
      echo "Local podspec changed for $pod_name (lock $expected, installed source $current${snapshot_checksum:+, Pods snapshot $snapshot_checksum}). Updating only this pod without refreshing spec repositories..."
      if ! (cd "$IOS_DIR" && pod update "$pod_name" --no-repo-update); then
        echo "CocoaPods could not update only $pod_name. Inspect the podspec diff and CocoaPods output, then retry; no blanket pod update was run." >&2
        rm -f "$specs_file"
        return 1
      fi
      PODSPEC_UPDATED=true
    fi
  done < "$specs_file"
  rm -f "$specs_file"
}

preflight() {
  local prebuild_stamp="$IOS_DIR/.beerpassport-prebuild-signature"
  local pods_stamp="$IOS_DIR/.beerpassport-pods-signature"
  local prebuild_signature pods_signature manifest_matches=false
  preflight_npm

  if [[ ! -x "$EXPO_CLI" ]]; then
    echo "Expo CLI is missing after npm synchronization. Check package.json/package-lock.json and retry." >&2
    return 1
  fi
  prebuild_signature="$(hash_inputs prebuild)"
  if [[ ! -d "$IOS_DIR" || ! -f "$IOS_DIR/Podfile" ]] || ! compgen -G "$IOS_DIR/*.xcworkspace" >/dev/null || [[ ! -f "$prebuild_stamp" || "$(<"$prebuild_stamp")" != "$prebuild_signature" ]]; then
    echo "Native Expo configuration changed or is not generated; synchronizing the iOS project without installing pods..."
    if ! "$EXPO_CLI" prebuild --platform ios --no-install; then
      echo "Expo iOS prebuild failed. Review app config/plugin diagnostics; no emulator services were started." >&2
      return 1
    fi
    prebuild_signature="$(hash_inputs prebuild)"
    printf '%s\n' "$prebuild_signature" > "$prebuild_stamp"
  else
    echo "Generated iOS project matches app config and native plugin inputs."
  fi

  if ! command -v pod >/dev/null 2>&1; then
    echo "CocoaPods is required to inspect and synchronize the iOS Pods sandbox. Install CocoaPods, then rerun the simulator launcher." >&2
    return 1
  fi
  local pods_project="$IOS_DIR/Pods/Pods.xcodeproj/project.pbxproj"
  if [[ -f "$IOS_DIR/Podfile.lock" && -f "$IOS_DIR/Pods/Manifest.lock" ]] && cmp -s "$IOS_DIR/Podfile.lock" "$IOS_DIR/Pods/Manifest.lock"; then
    manifest_matches=true
  fi
  pods_signature="$(hash_inputs pods):$(pod --version)"

  PODSPEC_UPDATED=false
  sync_local_podspecs
  if [[ "$PODSPEC_UPDATED" == true || ! -f "$pods_project" || "$manifest_matches" != true || ! -f "$pods_stamp" || "$(<"$pods_stamp")" != "$pods_signature" ]]; then
    if ! command -v pod >/dev/null 2>&1; then
      echo "CocoaPods is required to synchronize ios/Pods. Install CocoaPods, then rerun the simulator launcher." >&2
      return 1
    fi
    echo "Synchronizing the iOS Pods sandbox from the existing Podfile.lock (no spec-repository update)..."
    if ! (cd "$IOS_DIR" && pod install --no-repo-update); then
      echo "CocoaPods synchronization failed. Review the Podfile.lock/installed podspec diagnostics; the launcher did not run a blanket pod update." >&2
      return 1
    fi
    if ! cmp -s "$IOS_DIR/Podfile.lock" "$IOS_DIR/Pods/Manifest.lock"; then
      echo "pod install completed but Pods/Manifest.lock still differs from Podfile.lock. Inspect CocoaPods output before retrying." >&2
      return 1
    fi
    pods_signature="$(hash_inputs pods):$(pod --version)"
    printf '%s\n' "$pods_signature" > "$pods_stamp"
  else
    echo "CocoaPods sandbox and local podspecs match Podfile.lock."
  fi
}

case "${1:-preflight}" in
  preflight) preflight ;;
  signature) hash_inputs native ;;
  npm-check) preflight_npm ;;
  podspec-check)
    PODSPEC_CHECK_ONLY=true
    PODSPEC_UPDATED=false
    sync_local_podspecs
    ;;
  *) echo "Usage: $0 [preflight|npm-check|podspec-check|signature]" >&2; exit 2 ;;
esac
