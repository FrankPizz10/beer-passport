import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--resume")) {
  console.error("Usage: npm run ios:verify -- [--resume]");
  process.exit(2);
}
const run = (command, argv, env = process.env) =>
  execFileSync(command, argv, {
    cwd: root,
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const hash = (value) => createHash("sha256").update(value).digest("hex");
try {
  const owner = process.env.IOS_SIMULATOR_OWNER || "legacy";
  if (owner !== "legacy" && owner !== "codex")
    throw new Error(
      "UI verification may only control the Codex or legacy session.",
    );
  if (owner === "codex" && !process.env.IOS_SIMULATOR_UDID)
    throw new Error("Codex verification requires IOS_SIMULATOR_UDID.");
  const doctor = JSON.parse(
    run("bash", ["scripts/ios-doctor.sh", "--json"], {
      ...process.env,
      IOS_DOCTOR_INCLUDE_METRO_FINGERPRINT: "true",
    }),
  );
  if (!doctor.authenticatedReuseReady)
    throw new Error(
      "Doctor did not confirm authenticated test-mode reuse; run npm run ios:doctor -- --json.",
    );
  const account =
    owner === "codex"
      ? "jamie"
      : process.env.IOS_SIMULATOR_TEST_ACCOUNT || "alex";
  if (
    doctor.verifiedMetroMode !== "test" ||
    doctor.verifiedMetroAccount !== account
  )
    throw new Error(
      "Metro authentication mode or account differs from the requested test session.",
    );
  if (!/^[0-9a-f]{64}$/.test(doctor.verifiedMetroConfigFingerprint ?? ""))
    throw new Error(
      "Doctor did not provide a verified Metro configuration fingerprint.",
    );
  const inventory = JSON.parse(
    run("xcrun", ["simctl", "list", "devices", "available", "-j"]),
  );
  const devices = Object.values(inventory.devices).flat();
  const name = process.env.IOS_SIMULATOR_NAME || "iPhone 18 Pro Max";
  const device = devices.find(
    (item) =>
      item.state === "Booted" &&
      (process.env.IOS_SIMULATOR_UDID
        ? item.udid.toLowerCase() ===
          process.env.IOS_SIMULATOR_UDID.toLowerCase()
        : item.name === name),
  );
  if (!device) throw new Error(`No booted simulator named ${name}.`);
  run("python3", [
    "scripts/ios-device-owner.py",
    "verify",
    device.udid,
    owner,
    "-",
    root,
  ]);
  const appearance = run("xcrun", ["simctl", "ui", device.udid, "appearance"]);
  const project =
    process.env.IOS_VERIFY_COMPOSE_PROJECT || "beerpassport-local";
  if (
    !/^beerpassport-(local|workflow-[a-z0-9-]+)$/.test(project) &&
    project !== `beerpassport-frank-${process.getuid?.()}`
  )
    throw new Error("Invalid local verification Compose project.");
  const container = run("docker", [
    "ps",
    "--filter",
    "label=com.docker.compose.service=postgres",
    "--filter",
    `label=com.docker.compose.project=${project}`,
    "--format",
    "{{.ID}}",
  ]);
  if (!container || container.includes("\n"))
    throw new Error("Cannot uniquely identify the local Postgres container.");
  const fixture = run("docker", [
    "exec",
    container,
    "psql",
    "-U",
    "beerpassport",
    "-d",
    "beerpassport_dev",
    "-Atc",
    "SELECT id || '|' || cat_name FROM categories WHERE cat_name = 'Local Demo Category' AND archived_at IS NULL",
  ]);
  const category = /^(\d+)\|Local Demo Category$/.exec(fixture);
  if (!category)
    throw new Error(
      "Cannot uniquely identify the active synthetic category fixture.",
    );
  const revision = run("git", ["rev-parse", "HEAD"]);
  const files = run("git", ["ls-files", "-co", "--exclude-standard", "-z"])
    .split("\0")
    .filter(Boolean)
    .sort();
  const digest = createHash("sha256").update(revision);
  for (const file of files) {
    digest.update(file).update("\0");
    try {
      digest.update(readFileSync(path.join(root, file)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      digest.update("<deleted>");
    }
    digest.update("\0");
  }
  const fingerprint = hash(
    JSON.stringify({
      digest: digest.digest("hex"),
      device: device.udid,
      appearance,
      fixture,
      metroConfig: doctor.verifiedMetroConfigFingerprint,
    }),
  );
  const dir =
    process.env.IOS_VERIFY_RESULT_DIR ||
    path.join(
      root,
      ".expo",
      "verification",
      ...(owner === "legacy" ? [] : [owner]),
    );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const checkpoint = path.join(dir, "a3.json");
  let previous;
  try {
    previous = JSON.parse(readFileSync(checkpoint, "utf8"));
  } catch {
    /* no usable checkpoint */
  }
  const rows = [
    {
      id: "home",
      flow: ".maestro/authenticated-ios.yaml",
      expected: "Authenticated Home",
    },
    {
      id: "category",
      flow: ".maestro/catalog-entry.yaml",
      expected: `Category ${category[1]}: Local Demo Category`,
    },
  ];
  const result = {
    task: "A3",
    revision,
    fingerprint,
    device: device.udid,
    appearance,
    mode: doctor.checks.find((x) => x.name === "metro_mode")?.detail,
    fixture,
    rows: [],
  };
  const save = () =>
    writeFileSync(checkpoint, JSON.stringify(result, null, 2), { mode: 0o600 });
  let dependencyPassed = true;
  for (const row of rows) {
    const old =
      previous?.fingerprint === fingerprint &&
      previous.rows?.find((item) => item.id === row.id);
    if (
      args.includes("--resume") &&
      dependencyPassed &&
      old?.status === "passed"
    ) {
      result.rows.push({ ...old, resumed: true });
      save();
      continue;
    }
    if (!dependencyPassed) {
      result.rows.push({
        ...row,
        status: "blocked",
        observed: "Home prerequisite did not pass",
        attempts: 0,
        durationMs: 0,
      });
      save();
      continue;
    }
    const started = Date.now();
    const execution = spawnSync(
      "maestro",
      [
        "--udid",
        device.udid,
        "test",
        "-e",
        `CATEGORY_ID=${category[1]}`,
        row.flow,
      ],
      {
        cwd: root,
        encoding: "utf8",
        timeout: 180000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, MAESTRO_DISABLE_UPDATE_CHECK: "true" },
      },
    );
    const passed = execution.status === 0;
    result.rows.push({
      ...row,
      status: passed ? "passed" : "failed",
      observed: passed
        ? "Maestro assertions passed"
        : "Maestro assertions did not pass",
      durationMs: Date.now() - started,
      attempts: 1,
      resumed: false,
    });
    save();
    if (!passed) {
      dependencyPassed = false;
      // Output can contain app data, so expose only a bounded generic diagnostic.
      console.error(
        `${row.id}: Maestro failed${execution.error?.code ? ` (${execution.error.code})` : ` (exit ${execution.status})`}.`,
      );
    }
  }
  console.log(JSON.stringify(result));
  process.exit(result.rows.every((row) => row.status === "passed") ? 0 : 1);
} catch (error) {
  console.error(
    `iOS verification blocked: ${error.status === undefined ? error.message.slice(0, 500) : "required inspection command failed"}`,
  );
  process.exit(1);
}
