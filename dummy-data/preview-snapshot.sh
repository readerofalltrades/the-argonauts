#!/usr/bin/env bash
# Workspace-only helper. Run from the directory containing the reviewed archive.
set -euo pipefail
7z x -so repo_202612261312.7z server/src/services/scoreRules.js server/src/services/sessionRules.js server/src/services/streakRules.js |
  node dummy-data/preview.mjs --snapshot "$@"
