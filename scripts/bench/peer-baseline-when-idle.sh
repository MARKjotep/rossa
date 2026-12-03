#!/usr/bin/env bash
# Run the peer baseline (Bun group + Next.js Node group) only when the host is quiet.
# Idempotent: a fresh lock makes a second invocation exit 0 without doing work.
set -euo pipefail

export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
REPO_ROOT=$(cd -- "$SCRIPT_DIR/../.." && pwd)
cd "$REPO_ROOT"

LOG_DIR="$REPO_ROOT/.ai/reports/logs"
LOCK_DIR="$LOG_DIR/.peer-baseline.lock"
LOG_FILE="$LOG_DIR/peer-baseline.log"
MAX_LOAD=2.0
STALE_LOCK_MINUTES=30

mkdir -p "$LOG_DIR"

log_line() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG_FILE"
}

require_tool() {
  local tool=$1
  if ! command -v "$tool" >/dev/null 2>&1; then
    log_line "error: required tool '$tool' not found in PATH ($PATH)"
    printf 'error: required tool %s not found in PATH\n' "$tool" >&2
    exit 127
  fi
}

# --- atomic lock -----------------------------------------------------------
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  # Another invocation may own it. Exit quietly only if it is fresh.
  if [ -d "$LOCK_DIR" ] && [ -n "$(find "$LOCK_DIR" -maxdepth 0 -type d -mmin -"$STALE_LOCK_MINUTES" -print 2>/dev/null)" ]; then
    exit 0
  fi
  rm -rf "$LOCK_DIR"
  if ! mkdir "$LOCK_DIR" 2>/dev/null; then
    exit 0
  fi
fi
trap 'rm -rf "$LOCK_DIR"' EXIT

# --- duplicate-run guard ---------------------------------------------------
LATEST_DONE=$(ls -t "$LOG_DIR"/peer-baseline-*.done 2>/dev/null | head -n 1 || true)
if [ -n "$LATEST_DONE" ] && [ -n "$(find "$LATEST_DONE" -maxdepth 0 -mmin -360 -print 2>/dev/null)" ]; then
  log_line "skip recent completed run: $(basename "$LATEST_DONE")"
  exit 0
fi

# --- gate helpers ----------------------------------------------------------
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

blocking_processes() {
  local pids names
  pids=$(pgrep -f 'mds_stores|mdworker_shared|backupd' 2>/dev/null || true)
  if [ -z "$pids" ]; then
    return 0
  fi
  names=$(ps -o comm= -p $pids 2>/dev/null | awk -F/ '{print $NF}' | sort -u | paste -sd, - || true)
  printf '%s' "${names:-unknown}"
}

# Sets GATE_BUSY=1 with GATE_LOAD / GATE_BLOCKERS when the host is not quiet.
check_gate() {
  GATE_LOAD=$(load_average)
  GATE_BLOCKERS=$(blocking_processes)
  GATE_BUSY=0
  GATE_REASON=""

  if ! printf '%s' "$GATE_LOAD" | grep -Eq '^[0-9]+([.][0-9]+)?$'; then
    GATE_BUSY=1
    GATE_REASON="load-unavailable"
  elif awk -v load="$GATE_LOAD" -v max="$MAX_LOAD" 'BEGIN { exit !(load > max) }'; then
    GATE_BUSY=1
    GATE_REASON="load=$GATE_LOAD > $MAX_LOAD"
  fi

  if [ -n "$GATE_BLOCKERS" ]; then
    GATE_BUSY=1
    if [ -n "$GATE_REASON" ]; then
      GATE_REASON="$GATE_REASON; blockers=$GATE_BLOCKERS"
    else
      GATE_REASON="blockers=$GATE_BLOCKERS"
    fi
  fi
}

check_gate
if [ "$GATE_BUSY" -eq 1 ]; then
  log_line "skip host busy: ${GATE_REASON:-unknown}"
  exit 0
fi

require_tool bun
require_tool node

LOAD_START=$GATE_LOAD
HOST=$(hostname)
BUN_VERSION=$(bun --version 2>/dev/null || true)
NODE_VERSION=$(node --version 2>/dev/null || true)
STAMP=$(date -u +%Y%m%dT%H%M%SZ)

BUN_OUT="$LOG_DIR/peer-bun-$STAMP.json"
BUN_ERR="$LOG_DIR/peer-bun-$STAMP.err.log"
NEXT_OUT="$LOG_DIR/peer-next-$STAMP.log"
NEXT_ERR="$LOG_DIR/peer-next-$STAMP.err.log"
NEXT_JSON="$LOG_DIR/peer-next-$STAMP.json"
NEXT_RESULT="$REPO_ROOT/test/load/results/2026-12-03/next-framework.json"
NEXT_DIR="$REPO_ROOT/test/load/bench-deps/next"
DONE_FILE="$LOG_DIR/peer-baseline-$STAMP.done"

log_line "start host=$HOST load=$LOAD_START bun=$BUN_VERSION node=$NODE_VERSION"

# --- Bun group -------------------------------------------------------------
set +e
BENCH_HTTP_WARMUP_REQUESTS=1000 \
  BENCH_HTTP_SAMPLE_REQUESTS=5000 \
  BENCH_HTTP_SAMPLES=3 \
  BENCH_HTTP_CONCURRENCY=8 \
  bun run test/load/bun-framework-benchmark.ts >"$BUN_OUT" 2>"$BUN_ERR"
BUN_RC=$?
set -e

if [ "$BUN_RC" -ne 0 ]; then
  log_line "fail bun group rc=$BUN_RC stamp=$STAMP stdout=$BUN_OUT stderr=$BUN_ERR"
  exit "$BUN_RC"
fi

# --- re-check before the Next group ----------------------------------------
check_gate
if [ "$GATE_BUSY" -eq 1 ]; then
  {
    printf 'status=partial\n'
    printf 'stamp=%s\n' "$STAMP"
    printf 'host=%s\n' "$HOST"
    printf 'load_start=%s\n' "$LOAD_START"
    printf 'bun_version=%s\n' "$BUN_VERSION"
    printf 'node_version=%s\n' "$NODE_VERSION"
    printf 'bun_exit=%s\n' "$BUN_RC"
    printf 'bun_stdout=%s\n' "$BUN_OUT"
    printf 'bun_stderr=%s\n' "$BUN_ERR"
    printf 'next_skipped=%s\n' "${GATE_REASON:-unknown}"
    printf 'stopped_at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  } >"$DONE_FILE"
  log_line "partial after bun: host busy again (${GATE_REASON:-unknown}) stamp=$STAMP done=$DONE_FILE"
  exit 0
fi

# --- Next build if needed --------------------------------------------------
NEXT_BUILD_RC=0
if [ ! -f "$NEXT_DIR/.next/BUILD_ID" ]; then
  set +e
  (cd "$NEXT_DIR" && bunx next build) >"$LOG_DIR/peer-next-build-$STAMP.log" 2>&1
  NEXT_BUILD_RC=$?
  set -e
  if [ "$NEXT_BUILD_RC" -ne 0 ]; then
    log_line "fail next build rc=$NEXT_BUILD_RC stamp=$STAMP log=$LOG_DIR/peer-next-build-$STAMP.log"
    exit "$NEXT_BUILD_RC"
  fi
fi

# --- Next group ------------------------------------------------------------
set +e
node test/load/next-framework-benchmark.mjs >"$NEXT_OUT" 2>"$NEXT_ERR"
NEXT_RC=$?
set -e

if [ -f "$NEXT_RESULT" ]; then
  cp "$NEXT_RESULT" "$NEXT_JSON"
fi

if [ "$NEXT_RC" -ne 0 ]; then
  log_line "fail next group rc=$NEXT_RC stamp=$STAMP stdout=$NEXT_OUT stderr=$NEXT_ERR"
  exit "$NEXT_RC"
fi

# --- success record --------------------------------------------------------
{
  printf 'status=ok\n'
  printf 'stamp=%s\n' "$STAMP"
  printf 'host=%s\n' "$HOST"
  printf 'load_start=%s\n' "$LOAD_START"
  printf 'bun_version=%s\n' "$BUN_VERSION"
  printf 'node_version=%s\n' "$NODE_VERSION"
  printf 'bun_exit=%s\n' "$BUN_RC"
  printf 'next_exit=%s\n' "$NEXT_RC"
  printf 'next_build_exit=%s\n' "$NEXT_BUILD_RC"
  printf 'bun_stdout=%s\n' "$BUN_OUT"
  printf 'bun_stderr=%s\n' "$BUN_ERR"
  printf 'next_stdout=%s\n' "$NEXT_OUT"
  printf 'next_stderr=%s\n' "$NEXT_ERR"
  printf 'next_json=%s\n' "$NEXT_JSON"
  printf 'finished_at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} >"$DONE_FILE"

log_line "done host=$HOST load_start=$LOAD_START bun=0 next=0 stamp=$STAMP done=$DONE_FILE"
