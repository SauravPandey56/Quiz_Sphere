#!/usr/bin/env bash
# One baseline stage: reset the target exam, start monitors + profiler, run k6
# with N candidates, then collect profiler/explain evidence and verify integrity.
# Usage: bash load-test/run-stage.sh <N> [label]     (API must already run on :5100)
set -u
cd "$(dirname "$0")"
N="$1"; LABEL="${2:-stage-$1}"
K6="/c/Program Files/k6/k6.exe"
mkdir -p results
node seed.mjs --reset
SLOWMS=20 node profile.mjs on
rm -f .run/stop-monitor
powershell -NoProfile -ExecutionPolicy Bypass -File monitor.ps1 -Out "results/resources-$LABEL.csv" > "results/monitor-$LABEL.log" 2>&1 &
node monitorDb.mjs "results/db-$LABEL.csv" http://127.0.0.1:5100 > /dev/null 2>&1 &
sleep 6
echo "k6 start $(date -Iseconds)"
"$K6" run -q -e VUS="$N" -e LABEL="$LABEL" k6/exam.js > "results/k6-$LABEL.txt" 2>&1
echo "k6 exit $? $(date -Iseconds)"
sleep 4
touch .run/stop-monitor
sleep 8
node profile.mjs report "$LABEL" > "results/profile-$LABEL.txt" 2>&1
node profile.mjs off > /dev/null
node verify-integrity.mjs "$N" "$LABEL" > "results/integrity-$LABEL.txt" 2>&1; echo "integrity exit $?"
tail -16 "results/k6-$LABEL.txt"
cat "results/monitor-$LABEL.log"
