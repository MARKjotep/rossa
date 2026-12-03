#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$root"
output=${1:-test/load/results/v0.2.0-final/$(date -u +%Y%m%dT%H%M%SZ)}
mkdir -p -- "$(dirname -- "$output")"
mkdir -- "$output"
output=$(cd -- "$output" && pwd)

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" | tee -a "$output/host.log"; }

wait_for_quiet_host() {
  local stable=0 load cores idle backup attempt
  for ((attempt=0; attempt<20; ++attempt)); do
    load=$(sysctl -n vm.loadavg | awk '{print $2}')
    cores=$(sysctl -n hw.logicalcpu)
    idle=$(top -l 1 -n 0 | awk -F'[, ]+' '/^CPU usage:/ {for (i=1; i<=NF; ++i) if ($i == "idle") { print $(i-1); break }}')
    backup=$(tmutil status | awk '/Running =/ { gsub(/;/, "", $3); print $3 }')
    log "load=$load logical_cpus=$cores idle_pct=$idle time_machine_running=$backup"
    if [[ $backup == 0 ]] && awk -v load="$load" -v cores="$cores" -v idle="$idle" \
      'BEGIN {exit !(load != "" && cores > 0 && load <= 0.5 * cores && idle >= 70)}'; then
      stable=$((stable + 1))
      if ((stable == 3)); then return 0; fi
    else
      stable=0
    fi
    sleep 30
  done
  log "No qualifying host window in 10 minutes"
  return 1
}

if [[ ! -f test/load/bench-deps/next/.next/BUILD_ID ]]; then
  log "A production build of test/load/bench-deps/next is required."
  exit 1
fi

build_dir="$output/build"
mkdir -p "$build_dir/scripts"
cp -R src doc builder.ts tsconfig.json tsconfig.build.json package.json bun.lock \
  .npmignore README.md CHANGELOG.md SECURITY.md LICENSE "$build_dir/"
cp -R scripts/release "$build_dir/scripts/"
ln -s "$root/node_modules" "$build_dir/node_modules"
(
  cd "$build_dir"
  bun run build
  bun pm pack --ignore-scripts --destination "$output"
) >"$output/build.log" 2>&1 || { cat "$output/build.log" >&2; exit 1; }

archive="$output/rossa-0.2.0.tgz"
tar -xzf "$archive" -C "$output"
package="$output/package"
cmp "$build_dir/dist/index.js" "$package/dist/index.js"
cmp "$build_dir/dist/index.d.ts" "$package/dist/index.d.ts"
ln -s "$root/node_modules" "$package/node_modules"
mkdir -p "$package/test/load/http-performance"
ln -s "$root/test/load/bench-deps" "$package/test/load/bench-deps"
cp test/free-port.ts "$package/test/"
cp test/load/bun-http-generator.ts "$package/test/load/"
cp test/load/http-performance/shared-peer.ts "$package/test/load/http-performance/"
for fixture in fixtures.ts peer-fixture.ts; do
  sed -e 's|"../../../src/index"|"rossa"|g' -e 's|"../../../src/http/ctx"|"rossa"|g' \
    "test/load/http-performance/$fixture" > "$package/test/load/http-performance/$fixture"
done
(
  cd "$package"
  bun -e 'import { Rossa, Methods, route } from "rossa"; if (!Rossa || !Methods || !route) process.exit(1); console.log(import.meta.resolve("rossa"));'
) >"$output/package-entry.log"
grep -q '/package/dist/index.js$' "$output/package-entry.log"

shasum -a 256 "$archive" "$package/dist/index.js" "$package/dist/index.d.ts" bun.lock \
  test/load/bench-deps/bun/bun.lock test/load/bench-deps/next/bun.lock \
  test/load/http-performance/paired-listener.ts "$package/test/load/http-performance/"*.ts \
  >"$output/artifacts.sha256"
git rev-parse HEAD >"$output/source-base.txt"
(
  cd "$build_dir"
  find src -type f ! -name .DS_Store -print0 | xargs -0 shasum -a 256 | sort -k2
) >"$output/source.sha256"

bun - "$output" "$package" <<'JS'
const [output, sourceRoot] = process.argv.slice(2);
const variants = [
  ["bun-a", "raw-bun-fetch"], ["bun-b", "raw-bun-fetch"], ["rossa", "rossa"],
  ["elysia", "elysia"], ["hono", "hono"],
].map(([id, framework]) => ({ id, framework, sourceRoot, scenario: "peer-fixed-json" }));
for (const session of [1, 2]) {
  const config = {
    variants: session === 1 ? variants : variants.toReversed(),
    connectionPolicy: "keep-alive",
    warmupRequests: 3_000,
    warmupMs: 1_000,
    measurement: { requests: 100_000, concurrency: 8 },
    trials: 5,
    balancedOrder: true,
    output: `${output}/fixed-${session}-results.json`,
  };
  await Bun.write(`${output}/fixed-${session}.json`, JSON.stringify(config, null, 2) + "\n");
}
await Bun.write(`${output}/smoke.json`, JSON.stringify({
  variants,
  connectionPolicy: "keep-alive",
  warmupRequests: 16,
  measurement: { requests: 128, concurrency: 8 },
  trials: 1,
  output: `${output}/smoke-results.json`,
}));
JS

bun run test/load/http-performance/paired-listener.ts --config "$output/smoke.json" >"$output/smoke.log" 2>&1 || {
  cat "$output/smoke.log" >&2
  exit 1
}
bun -e 'const d = await Bun.file(process.argv[1]).json(); if (d.status !== "complete" || d.results.length !== 5 || d.results.some(r => r.measured.completed !== 128 || r.warmup.failed || r.measured.failed)) process.exit(1);' "$output/smoke-results.json"
log "Built and extracted the benchmark package at $output"
for session in 1 2; do
  wait_for_quiet_host
  log "Starting fixed JSON session $session"
  bun run test/load/http-performance/paired-listener.ts --config "$output/fixed-$session.json" >"$output/fixed-$session.log" 2>&1
  log "Fixed JSON session $session completed"
done
wait_for_quiet_host
log "Starting shared-client peer matrix"
(
  cd "$package"
  bun run test/load/http-performance/shared-peer.ts "$output/shared-client.json"
) | tee "$output/shared-client.log"
log "Shared-client peer matrix completed"
