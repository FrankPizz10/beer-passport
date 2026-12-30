#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/ios-simulator-selection.sh

INVENTORY='{"devices":{"iOS":[{"name":"iPhone 18 Pro Max","udid":"SHUTDOWN","state":"Shutdown"},{"name":"iPhone 18 Pro Max","udid":"BOOTED","state":"Booted"},{"name":"iPhone 17","udid":"FALLBACK-SHUTDOWN","state":"Shutdown"},{"name":"iPhone 16","udid":"FALLBACK-BOOTED","state":"Booted"}]}}'
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 18 Pro Max')" == $'BOOTED\tBooted\tiPhone 18 Pro Max' ]]
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 18 Pro Max' true)" == $'BOOTED\tBooted\tiPhone 18 Pro Max' ]]
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 19 Pro' '')" == $'BOOTED\tBooted\tiPhone 18 Pro Max' ]]
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 19 Pro' true)" == __NO_DEVICE__ ]]
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 18 Pro Max' true SHUTDOWN)" == $'SHUTDOWN\tShutdown\tiPhone 18 Pro Max' ]]
[[ "$(select_ios_simulator "$INVENTORY" 'iPhone 18 Pro Max' '' MISSING)" == __NO_DEVICE__ ]]
[[ "$(select_ios_simulator '{bad json' 'iPhone 18 Pro Max')" == __INVALID_JSON__ ]]
echo "iOS simulator duplicate-name and fallback selection scenarios passed."
