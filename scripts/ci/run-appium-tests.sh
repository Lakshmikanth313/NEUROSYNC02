#!/usr/bin/env bash
set -Eeuo pipefail

mkdir -p "Test Results/appium"

appium --address 127.0.0.1 --port 4723 --base-path / \
  > "$RUNNER_TEMP/appium-server.log" 2>&1 &
appium_pid=$!
trap 'kill "$appium_pid" 2>/dev/null || true' EXIT

ready=false
for attempt in $(seq 1 60); do
  if curl --silent --fail http://127.0.0.1:4723/status > /dev/null; then
    ready=true
    break
  fi
  sleep 2
done

if [[ "$ready" != true ]]; then
  cat "$RUNNER_TEMP/appium-server.log"
  exit 1
fi

APP_PATH="$HOME/.neurosync_build/app/outputs/apk/debug/app-debug.apk" \
  npm test --prefix appium-tests 2>&1 | tee "Test Results/appium/appium-tests.log"
