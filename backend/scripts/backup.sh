#!/usr/bin/env bash
# Dumps the MongoDB database referenced by MONGODB_URI to backend/backups/<timestamp>/.
# Requires the mongodump CLI (part of the MongoDB Database Tools, installed
# separately from the server — `brew install mongodb-database-tools` on macOS).
#
# Usage:
#   ./scripts/backup.sh                  # dump using MONGODB_URI from .env
#   BACKUP_DIR=/mnt/backups ./scripts/backup.sh   # write elsewhere (e.g. a mounted volume)
#
# Restore the result with ./scripts/restore.sh <path-to-dump-dir>.

set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

if [ -z "${MONGODB_URI:-}" ]; then
  echo "MONGODB_URI is not set (checked .env and the environment)." >&2
  exit 1
fi

if ! command -v mongodump >/dev/null 2>&1; then
  echo "mongodump not found. Install the MongoDB Database Tools:" >&2
  echo "  macOS:  brew install mongodb-database-tools" >&2
  echo "  Other:  https://www.mongodb.com/try/download/database-tools" >&2
  exit 1
fi

BACKUP_ROOT="${BACKUP_DIR:-$(pwd)/backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="$BACKUP_ROOT/$TIMESTAMP"

mkdir -p "$OUT_DIR"
echo "Dumping $MONGODB_URI -> $OUT_DIR"
mongodump --uri="$MONGODB_URI" --out="$OUT_DIR"

echo "Done. To restore this exact dump later:"
echo "  ./scripts/restore.sh \"$OUT_DIR\""
