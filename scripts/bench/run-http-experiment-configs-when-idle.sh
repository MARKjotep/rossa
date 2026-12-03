#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
LOG_DIR="$REPO_ROOT/.ai/reports/logs/http-benchmark-optimization"
LOG_FILE="$LOG_DIR/T459-T460-experiments.log"
CPU_LOAD_FRACTION=0.50
MIN_CPU_IDLE_PERCENT=70
STABLE_CHECKS=3
CHECK_INTERVAL_SECONDS=30
MAX_WAIT_SECONDS=$((6 * 60 * 60))

if [ "$#" -eq 0 ]; then
  printf 'Usage: %s <paired-listener-config.json> [...configs]\n' "$0" >&2
  exit 2
fi

mkdir -p "$LOG_DIR"
cd "$REPO_ROOT"

log_line() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" | tee -a "$LOG_FILE"
}

load_average() {
  local raw first
  raw=$(sysctl -n vm.loadavg 2>/dev/null || true)
  raw=${raw//[{}]/}
  first=$(printf '%s\n' "$raw" | awk '{print $1; exit}')
  if ! printf '%s' "$first" | grep -Eq '^[0-9]+([.][0-9]+)?$'; then
    raw=$(uptime 2>/dev/null || true)
    first=$(printf '%s\n' "$raw" | sed -E 's/.*load averages?: *//' | awk '{print $1; exit}')
  fi
  printf '%s' "$first"
}

cpu_idle_percent() {
  top -l 1 -n 10 2>/dev/null | awk -F'[, ]+' '/^CPU usage:/ { for (i = 1; i <= NF; i++) if ($i == "idle") { value = $(i - 1); gsub(/%/, "", value); print value; exit } }'
}

time_machine_running() {
  local status
  status=$(tmutil status 2>/dev/null || true)
  if printf '%s\n' "$status" | grep -Eq 'Running = 0'; then
    printf 'no'
  elif printf '%s\n' "$status" | grep -Eq 'Running = 1'; then
    printf 'yes'
  else
    printf 'unknown'
  fi
}

host_is_quiet() {
  local load cores max_load idle backup
  load=$(load_average)
  cores=$(sysctl -n hw.logicalcpu 2>/dev/null || true)
  idle=$(cpu_idle_percent)
  backup=$(time_machine_running)
  if ! printf '%s' "$load" | grep -Eq '^[0-9]+([.][0-9]+)?$' ||
     ! printf '%s' "$cores" | grep -Eq '^[1-9][0-9]*$' ||
     ! printf '%s' "$idle" | grep -Eq '^[0-9]+([.][0-9]+)?$' ||
     [ "$backup" = "unknown" ]; then
    log_line "host telemetry unavailable; waiting"
    return 1
  fi
  max_load=$(awk -v cores="$cores" -v fraction="$CPU_LOAD_FRACTION" 'BEGIN { printf "%.2f", cores * fraction }')
  if awk -v load="$load" -v max="$max_load" 'BEGIN { exit !(load > max) }'; then
    log_line "load=$load exceeds core-scaled limit=$max_load (cores=$cores)"
    return 1
  fi
  if awk -v idle="$idle" -v min="$MIN_CPU_IDLE_PERCENT" 'BEGIN { exit !(idle < min) }'; then
    log_line "CPU idle=$idle% is below minimum=${MIN_CPU_IDLE_PERCENT}%"
    return 1
  fi
  if [ "$backup" = "yes" ]; then
    log_line "Time Machine backup is active"
    return 1
  fi
  log_line "host check passed: load=$load/$cores cores (limit=$max_load), CPU idle=${idle}%, Time Machine inactive"
}

wait_for_quiet_host() {
  local began now stable=0
  began=$(date +%s)
  while true; do
    now=$(date +%s)
    if [ $((now - began)) -ge "$MAX_WAIT_SECONDS" ]; then
      log_line "gave up after six hours without a stable host window"
      return 1
    fi
    if host_is_quiet; then
      stable=$((stable + 1))
      if [ "$stable" -ge "$STABLE_CHECKS" ]; then
        log_line "host remained quiet for $(( (STABLE_CHECKS - 1) * CHECK_INTERVAL_SECONDS )) seconds"
        return 0
      fi
    else
      stable=0
    fi
    sleep "$CHECK_INTERVAL_SECONDS"
  done
}

for config in "$@"; do
  if [ ! -f "$config" ]; then
    log_line "missing config: $config"
    exit 2
  fi
  output=$(bun -e 'const config=await Bun.file(process.argv[1]).json(); console.log(config.output ?? "")' "$config")
  if [ -z "$output" ] || [ "$output" = "$config" ]; then
    log_line "config has no separate output path: $config"
    exit 2
  fi
  if [ -f "$output" ]; then
    existing_status=$(bun -e 'const result=await Bun.file(process.argv[1]).json(); console.log(result.status ?? "")' "$output" 2>/dev/null || true)
    if [ "$existing_status" = "complete" ]; then
      log_line "skipping completed config=$config output=$output"
      continue
    fi
  fi
  wait_for_quiet_host
  log_line "starting config=$config"
  if bun run test/load/http-performance/paired-listener.ts --config "$config" >>"$LOG_FILE" 2>&1; then
    log_line "completed config=$config"
  else
    status=$?
    log_line "failed config=$config exit=$status"
    exit "$status"
  fi
done

log_line "all supplied experiment configs completed"
