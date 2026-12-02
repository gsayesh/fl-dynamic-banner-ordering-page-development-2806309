#!/bin/sh
# Proves the browser's live price and the server's authoritative price are the same calculation.
# Needs the php and node command-line programs.   usage: sh tests/run.sh [number of cases]
cd "$(dirname "$0")/.." || exit 1
"${PHP:-php}" tests/parity.php "${1:-5000}" | node tests/parity.js
