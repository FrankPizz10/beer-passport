#!/usr/bin/env bash
# Shared read-only selection for ios-doctor and ios-simulator. For duplicate
# exact names, prefer a booted device; otherwise preserve inventory order.
select_ios_simulator() {
  local inventory="$1" requested_name="$2" explicit="${3:-}"
  SIMULATOR_INVENTORY="$inventory" SIMULATOR_NAME="$requested_name" SIMULATOR_EXPLICIT="$explicit" node -e '
    try {
      const { devices } = JSON.parse(process.env.SIMULATOR_INVENTORY);
      const available = Object.values(devices).flat();
      const matches = available.filter((device) => device.name === process.env.SIMULATOR_NAME);
      let selected = matches.find((device) => device.state === "Booted") ?? matches[0];
      if (!selected && process.env.SIMULATOR_EXPLICIT !== "true") {
        const phones = available.filter((device) => device.name.startsWith("iPhone"));
        selected = phones.find((device) => device.state === "Booted") ?? phones[0];
      }
      if (!selected) {
        process.stdout.write("__NO_DEVICE__");
      } else {
        process.stdout.write(`${selected.udid}\t${selected.state}\t${selected.name}`);
      }
    } catch {
      process.stdout.write("__INVALID_JSON__");
    }
  '
}
