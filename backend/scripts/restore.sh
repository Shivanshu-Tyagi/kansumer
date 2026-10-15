#!/usr/bin/env bash
# Restores a mongodump directory (produced by ./scripts/backup.sh) into the
# database referenced by MONGODB_URI. DESTRUCTIVE: every collection present
# in the dump replaces the corresponding live collection.
#
# Usage:
#   ./scripts/restore.sh backups/20260906T120000Z
#   ./scripts/restore.sh backups/20260906T120000Z --yes   # skip the confirmation prompt

set -euo pipefail
cd "$(dirname "$0")/.."

DUMP_DIR="${1:-}"
CONFIRM="${2:-}"

if [ -z "$DUMP_DIR" ]; then
  echo "Usage: $0 <path-to-dump-dir> [--yes]" >&2
  exit 1
fi

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

if [ -z "${MONGODB_URI:-}" ]; then
  echo "MONGODB_URI is not set (checked .env and the environment)." >&2
  exit 1
fi

if ! command -v mongorestore >/dev/null 2>&1; then
  echo "mongorestore not found. Install the MongoDB Database Tools:" >&2
  echo "  macOS:  brew install mongodb-database-tools" >&2
  echo "  Other:  https://www.mongodb.com/try/download/database-tools" >&2
  exit 1
fi

# mongodump nests the actual database dir one level down as <dump-dir>/<db-name>
DB_NAME="$(node -e "console.log(new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '') || 'test')")"
SOURCE_DIR="$DUMP_DIR/$DB_NAME"
if [ ! -d "$SOURCE_DIR" ]; then
  echo "Expected dump at $SOURCE_DIR but it doesn't exist." >&2
  echo "Pass the top-level dump directory (the one containing a '$DB_NAME' folder), not the folder itself." >&2
  exit 1
fi

echo "This will DROP and REPLACE every collection in the target database with the contents of:"
echo "  $SOURCE_DIR"
echo "Target: $MONGODB_URI"
if [ "$CONFIRM" != "--yes" ]; then
  read -r -p "Type 'restore' to continue: " REPLY
  if [ "$REPLY" != "restore" ]; then
    echo "Aborted."
    exit 1
  fi
fi

mongorestore --uri="$MONGODB_URI" --drop "$SOURCE_DIR"
echo "Restore complete."
