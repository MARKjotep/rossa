#!/usr/bin/env python3
"""Run a local SQL profile and redact hostname in memory before saving output."""
import os, socket, subprocess, sys
from pathlib import Path

root = Path("/Users/Marky/Desktop/$/rossa")
base = root / "test/load/results/2026-12-02/r06-07-sql-profile-final"
mode = sys.argv[1]
assert mode in ("repository", "rawSql")
env = os.environ.copy()
env.update({"BENCH_SQL_MODE": mode, "BENCH_SQL_WARMUP_CYCLES": "100", "BENCH_SQL_CYCLES": "1000", "BENCH_SQL_SAMPLES": "3"})
command = ["bun", "--cpu-prof", f"--cpu-prof-name={mode}.cpuprofile", f"--cpu-prof-dir={base.relative_to(root)}", "--cpu-prof-interval=1000", "--heap-prof", f"--heap-prof-name={mode}.heapprofile", f"--heap-prof-dir={base.relative_to(root)}", "--heap-prof-interval=524288", str(base / f"{mode}-entrypoint.ts")]
completed = subprocess.run(command, cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
host = socket.gethostname().encode()
marker = b"[redacted-hostname]"
stdout = completed.stdout.replace(host, marker) if host else completed.stdout
stderr = completed.stderr.replace(host, marker) if host else completed.stderr
(base / f"{mode}.stdout.json").write_bytes(stdout)
(base / f"{mode}.stderr.txt").write_bytes(stderr)
(base / f"{mode}.exit-status.txt").write_text(f"{completed.returncode}\n")
print(f"{mode}: exit={completed.returncode}, stdout_bytes={len(stdout)}, stderr_bytes={len(stderr)}")
sys.exit(completed.returncode)
